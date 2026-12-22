"""Sonata's Pianist: an original faceless porcelain mannequin, 1.75 m tall.

blender -b --factory-startup --python-exit-code 1 -P tools/blender/pianist.py

Its shape is measured from the standing views of assets/character/pianist/01-porcelain.png, and the lengths of its limbs
from real men. Every piece is a small cage
of quads under a subdivision surface. The loops of a cage follow the limb and its seams, and its points lie on smooth
solids lofted through the traced outlines. Each solid is a function that returns the distance to its surface.
Millimetres here and metres in Blender. He faces -y and his left is +x.
"""
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2] if "__file__" in globals() else Path(bpy.data.filepath).parents[3]
WORK = ROOT / "assets/character/pianist"
PORCELAIN, EBONY, BRASS, GOLD = (.81, .725, .61), (.006, .006, .007), (.66, .42, .16), (.88, .5, .13)  # linear, unlit

# --- The sheet ---------------------------------------------------------------------------------------------------------

K = 1800 / 790.5  # millimetres per pixel of the standing views
SOLE = 880.6  # row of the ground
MIDDLE = 1140  # column of the body's vertical axis in the side view


def Z(row): return (SOLE - np.asarray(row, float)) * K
def Y(col): return (np.asarray(col, float) - MIDDLE) * K


# --- Solids ------------------------------------------------------------------------------------------------------------

def smin(a, b, k):
    """Join two solids with a fillet about k wide."""
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * .25


def smax(a, b, k):
    """Keep what two solids share and round the edge between them."""
    return -smin(-a, -b, k)


def sstep(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


class Curve:
    """A smooth profile through measured samples: a monotone cubic, then a light gaussian."""

    def __init__(self, x, v, sigma=0., step=.5):
        x, v = np.asarray(x, float), np.asarray(v, float)
        order = np.argsort(x)
        x, v = x[order], v[order]
        h = np.diff(x)
        d, m = np.diff(v) / h, np.zeros_like(v)
        if len(x) > 2:
            a, b, same = 2 * h[1:] + h[:-1], h[1:] + 2 * h[:-1], d[1:] * d[:-1] > 0
            with np.errstate(divide="ignore", invalid="ignore"):
                m[1:-1] = np.where(same, (a + b) / (a / d[:-1] + b / d[1:]), 0)
        m[0], m[-1] = d[0], d[-1]
        g = np.arange(x[0], x[-1] + step, step)
        i = np.clip(np.searchsorted(x, g, "right") - 1, 0, len(h) - 1)
        t, H = np.clip((g - x[i]) / h[i], 0, 1), h[i]
        y = ((2*t**3 - 3*t**2 + 1) * v[i] + (t**3 - 2*t**2 + t) * H * m[i]
             + (-2*t**3 + 3*t**2) * v[i+1] + (t**3 - t**2) * H * m[i+1])
        if sigma > 0:
            r = int(4 * sigma / step)
            w = np.exp(-(np.arange(-r, r + 1) * step)**2 / (2 * sigma * sigma))
            y = np.convolve(np.concatenate([2*y[0] - y[r:0:-1], y, 2*y[-1] - y[-2:-r-2:-1]]), w / w.sum(), "valid")
        self.g, self.y = g, y

    def __call__(self, q): return np.interp(q, self.g, self.y)


def rows(table, sigma=5):
    """{row: pixels} to millimetres over height."""
    return Curve(Z(list(table)), np.array(list(table.values()), float) * K, sigma)


def cols(table, sigma=5):
    """{row: column of the side view} to y over height."""
    return Curve(Z(list(table)), Y(list(table.values())), sigma)


def par(table):
    """Any other pair of sheet measurements, left in pixels."""
    return Curve(list(table), list(table.values()), 1., .1)


class Dome:
    """An outline that starts from a crown. Sampling it over the root of the depth keeps the pole round."""

    def __init__(self, top, table, side, sigma=.15):
        r, v = np.array(list(table), float), np.array(list(table.values()), float)
        self.top, self.curve = top, Curve(np.sqrt(np.maximum(r - top, 0)), Y(v) if side else v * K, sigma, .01)

    def __call__(self, z): return self.curve(np.sqrt(np.maximum(SOLE - z / K - self.top, 0)))


def section(dx, dy, right, left, front, back, nf, nb):
    """Distance to a rounded section with its own half width on each side and its own depth in front and behind."""
    R, D, n = np.where(dx >= 0, right, left), np.where(dy < 0, front, back), np.where(dy < 0, nf, nb)
    rho = ((np.abs(dx) / R + 1e-9)**n + (np.abs(dy) / D + 1e-9)**n)**(1 / n)
    reach, t = np.sqrt(dx*dx + dy*dy) / np.maximum(rho, 1e-6), sstep((rho - .35) / .5)
    small = np.minimum(np.minimum(right, left), np.minimum(front, back))  # one core for all four quarters
    return small * (1 - t) * (rho * rho - 1) * .5 + (rho - 1) * reach * t


class Loft:
    """A solid along the height, from half widths in the front view and outlines in the side view."""

    def __init__(self, centre, outer, inner, front, back, middle, nf=2.2, nb=2.2):
        self.p = centre, outer, inner, front, back, middle, nf, nb

    def raw(self, x, y, z):
        c, o, i, f, b, m, nf, nb = (q(z) if callable(q) else q for q in self.p)
        yc = f + (b - f) * m
        return section(x - c, y - yc, np.maximum(o - c, 1), np.maximum(c - i, 1), np.maximum(yc - f, 1),
                       np.maximum(b - yc, 1), nf, nb)

    def __call__(self, x, y, z):
        g = self.raw(x, y, z)
        d = self.raw(x, y, z + 1) - g
        return g / np.sqrt(1 + np.minimum(d * d, 25))

    def axis(self, z):
        """The middle of the section at every height."""
        c, _, _, f, b, m, _, _ = (q(z) if callable(q) else np.full(np.shape(z), float(q)) for q in self.p)
        return np.stack([c, f + (b - f) * m, z], -1)


def ball(x, y, z, c, r): return np.sqrt((x - c[0])**2 + (y - c[1])**2 + (z - c[2])**2) - r


def capsule(x, y, z, a, b, ra, rb):
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d @ d), 0, 1)
    return np.sqrt((x - a[0] - t*d[0])**2 + (y - a[1] - t*d[1])**2 + (z - a[2] - t*d[2])**2) - (ra + (rb - ra) * t)


def egg(x, y, z, c, size, n):
    """A rounded block given by its half sizes."""
    d = [np.abs(q - o) / r for q, o, r in zip((x, y, z), c, size)]
    rho = sum((v + 1e-9)**n for v in d)**(1 / n)
    r = np.sqrt((x - c[0])**2 + (y - c[1])**2 + (z - c[2])**2)
    t = sstep((rho - .35) / .5)
    return min(size) * (1 - t) * (rho * rho - 1) * .5 + (rho - 1) * r / np.maximum(rho, 1e-6) * t


def above(seam, x, y, z):
    """Distance above a seam z = seam(x, y)."""
    a = seam(x, y)
    return (z - a) / np.sqrt(1 + (seam(x + 1, y) - a)**2 + (seam(x, y + 1) - a)**2)


def ring(table, cx, cy, rx, ry, sigma=4):
    """A seam around a limb: {degrees from the front, 90 outside, 180 behind, 270 inside: row}."""
    k = sorted(table)
    c = Curve([a + turn for turn in (-360, 0, 360) for a in k], Z([table[a] for a in k] * 3), sigma, .5)
    return lambda x, y: c(np.degrees(np.arctan2((x - cx) / rx, -(y - cy) / ry)))


# --- Legs --------------------------------------------------------------------------------------------------------------

LEG_OUT = rows({410:55.5,420:56.6,424:57.2,432:58.7,440:60,448:61,456:62,464:62.7,472:63.1,480:63.3,488:63.3,496:63,504:62.4,512:61.6,520:60.8,528:59.7,536:58.6,544:57.4,552:56.2,560:54.8,568:53.4,576:52,584:50.6,592:49.4,600:48.5,608:48,616:48.2,624:48.2,632:47,640:46.1,648:46.5,656:48,664:49.4,672:50.7,680:51.6,688:52.1,696:52.1,704:51.6,712:50.5,720:49.1,728:47.7,736:46.2,744:44.7,752:43.5,760:42.3,768:41.2,776:40.2,784:39.3,792:38.7,800:38.2,808:38,816:38.2,824:38.8,832:39.4,850:40})
LEG_IN = rows({410:9,440:8,456:7,464:5.6,472:4.4,480:3.8,488:3.4,496:3.3,504:3.4,512:3.9,520:4.5,528:5.2,536:5.9,544:6.6,552:7.3,560:7.9,568:8.4,576:8.8,584:8.9,592:9,600:9,608:8.7,616:8.4,624:8.6,632:10.6,640:11.2,648:12.4,656:12.5,664:11.6,672:10.2,680:8.8,688:7.8,696:7.4,704:7.5,712:8.1,720:9.2,728:10.3,736:11.4,744:12.2,752:12.8,760:13.4,768:13.7,776:14,784:14.3,792:14.4,800:14.2,808:13.8,816:12.8,824:11.5,832:10.8,850:10})
LEG_FRONT = cols({410:1102,430:1099.5,448:1098,456:1097.4,464:1096.8,472:1096.6,480:1096.6,488:1096.9,496:1097.2,504:1097.6,512:1098.2,520:1099,528:1100.1,536:1101.1,544:1102.2,552:1103.4,560:1104.7,568:1106.4,576:1107.9,584:1109.6,592:1111.3,600:1112.7,608:1113.6,616:1113.7,624:1113.9,632:1115.4,640:1119,648:1121.2,656:1123.2,664:1124.3,672:1124.6,680:1125,688:1125.2,696:1125.4,704:1125.8,712:1126.5,720:1127.3,728:1128.3,736:1129.4,744:1130.3,752:1131.2,760:1131.9,768:1132.4,776:1133,784:1133.3,792:1133.4,800:1133.3,808:1133,816:1132.1,824:1130.7,832:1129.6,850:1128})
LEG_BACK = cols({410:1160,440:1161.5,456:1162.6,464:1163.2,472:1163.3,480:1163,488:1163.3,496:1163.7,504:1163.8,512:1163.7,520:1163.5,528:1163,536:1162.6,544:1161.9,552:1161.3,560:1160.5,568:1159.7,576:1159,584:1158.4,592:1157.9,600:1157.9,608:1158.6,616:1159.7,624:1161.3,632:1161.6,640:1162.2,648:1164.1,656:1166.8,664:1169,672:1170.8,680:1172.4,688:1173.5,696:1173.8,704:1173.6,712:1172.6,720:1171.4,728:1169.9,736:1168.8,744:1167.7,752:1166.8,760:1166.1,768:1165.4,776:1164.7,784:1164.3,792:1163.8,800:1163.7,808:1163.7,816:1163.8,824:1164.7,832:1165.5,850:1168})
def leg_middle(z): return (LEG_OUT(z) + LEG_IN(z)) / 2
LEG_ROUND = rows({440:2.9/K,452:2.85/K,470:2.5/K,490:2.25/K,850:2.25/K})  # squarer where it meets the pelvis
leg = Loft(leg_middle, LEG_OUT, LEG_IN, LEG_FRONT, LEG_BACK, .5, LEG_ROUND, LEG_ROUND)

STRETCH = {"shoulder": 1.04, "elbow": 1.034, "twist": 1.034, "hand": .91, "hip": .976, "knee": .895, "ankle": .832}  # along each bone
HIP = 30 * K, float(Y(1131)), float(Z(452))
KNEE = float(leg_middle(Z(640))), float(Y(1140.5)), float(Z(641))
ANKLE = 25.4 * K, float(Y(1148)), float(Z(837))
ANKLE_SEAM = ring({0:824.5,30:825.4,60:828.5,90:832.6,115:832.3,148:830,180:828.6,212:830,245:832.3,270:832.6,300:828.5,330:825.4}, ANKLE[0], ANKLE[1], 13.5, 17.5)




FOOT_MIDDLE = par({1067:35.5,1080:33.4,1090:32,1100:30.6,1115:28.6,1130:27,1150:25.8,1175:25.6})
FOOT_WIDTH = par({1060:19.6,1072:19.8,1078:20.3,1084:20.8,1090:20.9,1096:20.6,1104:19.2,1114:17.2,1125:15.8,1135:15,1150:14,1160:11,1166:9,1175:8})
FOOT_TOP = par({1060:867,1070:867,1080:866.6,1091:863.4,1105:855.6,1114:847.6,1123:839.4,1129:834,1138:836,1150:846,1160:860,1166:872,1170:876,1175:878})
heel = Loft(rows({800:25.2,824:25.3,840:25.6,884:25.8}),
            rows({800:37,816:37.4,824:38.2,832:38.4,840:38.6,850:39.8,860:41,870:41.8,884:41.8}),
            rows({800:13.5,824:12.1,832:12,840:12,850:11.2,860:10.2,868:9.6,884:9.6}),
            cols({800:1131,824:1130.4,832:1129,840:1123.5,850:1118,860:1114,884:1112}),
            cols({800:1164,824:1164.6,832:1165.6,840:1166.9,848:1169.2,856:1171,864:1172.2,872:1172.4,884:1172}), .6)


def forefoot(x, y, z):
    def cross(y):
        t = y / K + MIDDLE
        cap = np.sqrt(1 - np.clip((1084.5 - t) / 16.2, 0, .9995)**2)
        h, w = np.maximum(Z(FOOT_TOP(t)), 1.2), FOOT_WIDTH(t) * K * cap**.8
        z0 = np.minimum(.4 * h, 17)
        return section(x - FOOT_MIDDLE(t) * K, z0 - z, w, w, (h - z0) * cap, (z0 + .4) * cap, 2.2, 2.4)
    a = cross(y)
    d = (cross(y + .5) - a) / .5
    return np.maximum(a / np.sqrt(1 + np.minimum(d * d, 9)), Y(1068.3) - y)


def sole(x, y, z):
    """The foot, running on up into the shin."""
    t = y / K + MIDDLE
    f = smin(smax(forefoot(x, y, z), y - Y(1163), 14), smax(heel(x, y, z), -z, 13), 22)
    arch = 4.6 * np.exp(-((t - 1127) / 14)**2) * sstep((25*K - x) / 26 + .5)
    return smax(f, arch - z, 12 + 6 * sstep((t - 1156) / 12))


# --- Trunk -------------------------------------------------------------------------------------------------------------

def mirrored(width): return lambda z: -width(z)


TRUNK_WIDTH = rows({300:38,330:37.6,344:37.9,352:37.8,360:38.6,368:40.7,376:43.2,384:46.2,392:49.3,400:52,408:53.9,416:55.1,424:55.8,432:55.6,440:54,450:50,458:44,466:33,474:22})
trunk = Loft(0., TRUNK_WIDTH, mirrored(TRUNK_WIDTH),
             cols({300:1097.5,328:1096.6,336:1097.2,344:1098.1,352:1098.5,360:1098.4,368:1097.9,376:1097.4,384:1096.8,392:1095.4,400:1094.2,408:1093,416:1091.8,424:1091.3,432:1091.5,440:1092.8,448:1095.2,453:1097,460:1100.5,468:1106,474:1111}),
             cols({300:1167,330:1163.5,350:1161,370:1160.8,376:1161.2,384:1162,392:1163.9,400:1166.9,408:1170.3,416:1173.3,424:1175.3,432:1176.3,440:1175.7,446:1174.1,452:1171,457:1167,461:1163,466:1159,474:1153}), .56, 2.15, 2.2)


# --- Hips --------------------------------------------------------------------------------------------------------------
# The pelvis is a shield that narrows downwards. The thigh is the outer piece: it climbs highest on the outside of the hip,
# where its flat side turns past the pelvis, and slopes down to the inside, so that its front clears the lap as he sits.
# A black ball at its end turns inside the pelvis and shows between the two.

SHELL, LIP, TURN = 6.5, 4.5, 8  # a shell's thickness, how wide its soft edge is and how far it turns inwards
HIP_BALL, HIP_MIDDLE, HIP_WIDE = 70, 70, 52  # the ball's radius, its middle across and half its width on the inside
SEAT_GAP, SEAT_DEEP = .8, 3.5  # the dark hairline around a brass piece and how far its foot sits under the porcelain
HIP_BRASS = 13.5  # radius
# Brass profiles from the foot to the middle, as parts of the radius: how far out and how high over the porcelain. The last
# height is the middle's.
PIN = ((1, None), (1, .13), (.985, .2), (.945, .25), (.835, .36), (.785, .4), (.71, .418), (.4, .43), .435)  # a flat face and a bevel
DISC = ((1, None), (1, .06), (.985, .1), (.94, .13), (.75, .185), (.54, .22), (.49, .235), (.44, .22), (.41, .14), (.36, .06), (.28, .06), (.22, .13), (.12, .19), .205)  # a low cone, a ring, a hollow and a bead


def off_hip(y, z): return np.hypot(y - HIP[1], z - HIP[2])


def hips(x, y, z):
    """The trunk, rounded behind over the balls and closed underneath."""
    seat = off_hip(y, z) - HIP_BALL - SHELL - 12 + 40 * sstep((HIP[1] + 20 - y) / 50) + 30 * sstep((np.abs(x) - 90) / 22)
    return smax(smin(trunk(x, y, z), seat, 34), HIP[2] - 43 + 6 * sstep((HIP[1] - y) / 60) - z, 28)


def waist_hem(x, y):
    """The top of the pelvis, below the chest's hem. The band between them is wider in front, where the chest comes down as he
    leans. It is drawn higher by what the pelvis sits lower on him than on the sheet."""
    return chest_hem(x, y) + LOWER["pelvis"] - 5 - 9 * (1 - sstep((y / K + MIDDLE - 1100) / 60))


def waist_core(x, y, z):
    """The black inside of the waist, which narrows upwards into the chest."""
    up = z - Z(330)
    return smax(trunk(x, y, z) + SHELL + 3 + 12 * sstep(up / 70), up - 85, 24)


def chest_core(x, y, z):
    """The black hollow inside the chest."""
    return smax(chest(x, y, z) + SHELL + 2.5, z - Z(262), 30)


def hip_socket(x, y, z):
    """The black hollow inside the pelvis. It widens at the side, where the thigh turns past it."""
    return smax(smax(hips(x, y, z) + SHELL + 2.5, off_hip(y, z) - 90 - 16 * sstep((np.abs(x) - 88) / 24), 10), 8 - np.abs(x), 10)


def thigh(x, y, z):
    """The leg, with its end rounded over the ball like the tip of a thumb. In front it tapers to the knee, under the kneecap."""
    across, far = np.maximum(x - 74, 0) / 68, np.hypot((y - HIP[1]) * .95, np.maximum(z - HIP[2], 0)) / 76
    cap = 72 * ((across**2.4 + far**2.4 + 1e-9) ** (1 / 2.4) - 1) - 40 * sstep((HIP[2] + 12 - z) / 50)
    taper = 9 * (1 - sstep((z - KNEE[2] - 38) / 75)) * sstep((KNEE[1] - y - 8) / 26)
    return smax(leg(x, y, z) + taper, cap, 8)


def hip_core(x, y, z):
    """The black ball at the end of the thigh, growing out of its inside."""
    ball = section(x - HIP_MIDDLE, off_hip(y, z), HIP_WIDE + 6, HIP_WIDE, HIP_BALL, HIP_BALL, 2.4, 2.7)
    return smin(ball, smax(thigh(x, y, z) + SHELL + 2.5, z - HIP[2] + 25, 20), 16)


def line(table, at, hinge=(0, *HIP[1:]), stretch=(1, 1)):
    """A closed line through some points by column, given in millimetres across, forward and up from a joint's axis.
    `stretch` is what his own lengths do above and below it."""
    count = len(table)
    turns = [i + turn for turn in (-count, 0, count) for i in range(count)]
    across, forward, up = (Curve(turns, v, .45, .05)(at) for v in np.tile([table[i] for i in range(count)], (3, 1)).T.astype(float))
    return np.stack([hinge[0] + across, hinge[1] - forward, hinge[2] + up / np.where(up > 0, *stretch)], 1)


# The pelvis's edge: up the front from between the legs, over the hip, down behind it, round under the buttock and back.
# Its columns start up the front, where the strip between the legs begins, so that all of them meet the edge squarely.
HIP_EDGE = line({0: (13.5, 78, -6), 1: (16, 84, 26), 2: (26, 88, 52), 3: (42, 85, 73), 4: (61, 78, 84), 5: (82, 63, 82), 6: (101, 45, 83), 7: (116, 22, 86),
                 8: (123, -4, 88), 9: (121, -30, 83), 10: (115, -54, 70), 11: (108, -73, 50), 12: (98, -86, 24), 13: (82, -87, -2), 14: (60, -80, -22),
                 15: (37, -67, -33), 16: (18, -52, -43), 17: (10.5, -25, -43), 18: (10, 10, -41), 19: (10, 46, -33)}, np.interp(np.arange(24), (0, 14, 24), (2, 15, 22)))
# The thigh's edge: from the middle of its front up to the outside, down behind, between the legs and up again.
THIGH_EDGE = line({0: (76, 70, 30), 1: (90, 60, 44), 2: (98, 46, 57), 3: (103, 29, 67), 4: (105, 10, 72), 5: (105, -10, 72), 6: (103, -29, 67), 7: (99, -46, 57),
                   8: (93, -59, 41), 9: (85, -69, 20), 10: (76, -74, -3), 11: (58, -73, -25), 12: (40, -64, -41), 13: (24, -44, -50), 14: (14.5, -14, -52.5),
                   15: (12.5, 14, -49), 16: (16, 40, -37), 17: (26, 57, -20), 18: (40, 68, -1), 19: (58, 73, 16)}, np.arange(20))


# --- Knees -------------------------------------------------------------------------------------------------------------
# The thigh and the shin end around a black hinge with a brass disc on each side. The kneecap is a plate of its own and stands
# a little proud of both. It turns about half as far as the shin, so it slides over both edges as the leg straightens.
# Forward and up are measured from the hinge in his own lengths, which shorten the leg.

KNEE_DISC, KNEE_DRUM = 33.5, 37  # radius of the brass and of the black hinge
KNEECAP, KNEECAP_WIDE, KNEECAP_THICK, KNEECAP_TURN = 63.5, 45, 4, .47  # radius, half its width, thickness and share of the bend


def off_knee(x, y, z):
    """Across, forward and up from the hinge."""
    up = z - KNEE[2]
    return x - KNEE[0], KNEE[1] - y, up * np.where(up > 0, STRETCH["hip"], STRETCH["knee"])


def shin(x, y, z):
    """The leg, with a rounder front at the top that carries the kneecap."""
    across, forward, up = off_knee(x, y, z)
    collar = section(across, np.hypot(forward, up), 38, 38, 56.8, 56.8, 2.3, 2.3)
    return smin(leg(x, y, z), smax(collar, 14 - forward, 14), 8)


def kneecap(x, y, z):
    """Measured without his lengths, since only its own bone moves it."""
    across, forward, up = x - KNEE[0], KNEE[1] - y, z - KNEE[2]
    turn = np.degrees(np.arctan2(up, np.maximum(forward, 1)))
    low = 1.8 * sstep((-turn - 22) / 26) + .8 * sstep((turn - 5) / 15) - 5 * sstep((turn - 22) / 14)  # out over the shin, in at the thigh
    return section(across, np.maximum(np.hypot(forward, up) - low, 0), KNEECAP_WIDE, KNEECAP_WIDE, KNEECAP, KNEECAP, 2.3, 2.3)


def knee_drum(x, y, z, less=0):
    across, forward, up = off_knee(x, y, z)
    return section(across, np.hypot(forward, up), 37 - less, 37 - less, KNEE_DRUM - less, KNEE_DRUM - less, 4, 4)


def knee_core(x, y, z):
    """The black hinge on the end of the thigh. A ridge in front hides the brass on the far side."""
    across, forward, up = off_knee(x, y, z)
    ridge = smax(section(across, np.hypot(forward, up), 26, 26, 43, 43, 3, 3), 6 - forward, 8)
    return smin(smin(knee_drum(x, y, z), ridge, 6), smax(thigh(x, y, z) + SHELL + 2.5, KNEE[2] - 4 - z, 10), 10)


def shin_core(x, y, z): return smin(knee_drum(x, y, z, 1), smax(leg(x, y, z) + SHELL + 2.5, z - KNEE[2] + 72, 14), 14)


def both(half, count, hinge=KNEE, stretch=(STRETCH["hip"], STRETCH["knee"])):
    """A loop that is the same inside as outside, from the front to the back."""
    return line({**{i: p for i, p in enumerate(half)}, **{count - i: (-p[0], *p[1:]) for i, p in enumerate(half) if 0 < i < count / 2}},
                np.arange(count), hinge, stretch)


KNEE_HEM = both([(0, 50, 22), (16, 47, 23.5), (29, 39, 31), (40, 34, 41), (44, 20, 51), (45, 6, 54.5), (44, -8, 54.5), (38, -22, 51), (29, -34, 47.5), (15, -43, 45.5), (0, -47, 45)], 20)
SHIN_HEM = both([(0, 55, 13), (16, 51, 13), (28, 42, 15), (38, 38, -1), (41, 26, -28), (42, 4, -39), (42, -21, -42), (30, -46, -50), (0, -58, -54)], 16)



RIB_WIDTH = rows({190:84,205:83,216:81,225:80,232:79,240:77.6,248:75.2,256:71.6,264:66.6,272:61.8,280:59.3,288:57,296:54.5,304:52,312:49.3,320:46.9,328:44.5,336:42.4,344:40.6,352:39})
ribs = Loft(0., RIB_WIDTH, mirrored(RIB_WIDTH),
            cols({190:1127,205:1126,211:1123.6,214:1120.2,216:1118.4,224:1112.5,232:1106.3,240:1101.2,248:1096.5,256:1093,264:1090.4,272:1088.9,280:1088.4,288:1088.3,296:1088.4,304:1089.2,312:1090,320:1091.2,328:1092.8,344:1096}),
            cols({190:1165.5,196:1169,205:1174.5,211:1177.8,216:1180.6,224:1183.8,232:1186,240:1187,248:1187.2,256:1186.5,264:1185.4,272:1183.5,280:1181.3,288:1178.6,296:1175.8,304:1173.4,312:1171.6,320:1170.2,330:1169,345:1168}),
            rows({190:.7/K,262:.7/K,300:.6/K,344:.56/K}),
            rows({190:2/K,262:2.05/K,300:2.5/K,344:2.7/K}), rows({190:3/K,225:3.4/K,262:3.2/K,300:2.6/K,344:2.6/K}))
SHOULDER_TOP = par({0:195.5,23:196.3,29:199,35:202,42:205,50:208,59:211,70:214.4,80:218,95:226})
SHOULDER_FRONT = par({0:213,23:212.5,35:211,45:210.5,60:213,70:216.5,80:221,95:230})
CHEST_SIDE = rows({195:73,205:72.3,214:71.3,216:70.2,220:67.9,224:65.7,232:63.8,240:62.7,248:62,256:61.6,264:61.3,272:61,282:61,300:61})
COLLAR = par({1100:218,1110:215.4,1118:213,1122:211.8,1126:210,1130:207.7,1135:205,1140:202.5,1145:200.3,1150:198.4,1155:196.9,1160:196,1165:195.9,1168:196.4,1172:197.2,1185:200})
def collar_seam(x, y): return Z(COLLAR(y / K + MIDDLE))
def from_collar(x, y):
    """0 at the neck, 1 where the chest is on its own."""
    c = y / K + MIDDLE
    return sstep((np.hypot(x / K / 24, (c - 1147) / 21) - 1) / (.4 + .5 * sstep((1142 - c) / 14)))


SHOULDER = 63.5 * K, float(Y(1153.6)), float(Z(243))


def shoulders(x, y, z):
    """Distance above the slope from the nape over the collarbones."""
    def height(x, y):
        a, c = np.abs(x) / K, y / K + MIDDLE
        ridge, top = 1165 - 12 * np.clip((a - 23) / 47, 0, 1), SHOULDER_TOP(a)
        s = np.clip((ridge - c) / (ridge - 1118), 0, 1.05)
        slope = top + np.maximum(SHOULDER_FRONT(a) - top, 1) * (s / .87)**1.7 + 6 * (np.maximum(c - ridge, 0) / 20)**2
        return Z(COLLAR(c) + (slope - COLLAR(c)) * from_collar(x, y))
    a = height(x, y)
    return (z - a) / np.sqrt(1 + np.minimum((height(x + 1, y) - a)**2 + (height(x, y + 1) - a)**2, 9))


def chest_hem(x, y):
    a, w = np.minimum(np.abs(x) / K, 44), sstep((y / K + MIDDLE - 1105) / 50)
    return Z((1 - w) * (318 + 24 * (a / 40)**1.9) + w * (327.4 + 15.4 * (a / 39.5)**1.9))


def chest_side(x, z):
    s = CHEST_SIDE(z)
    return (np.abs(x) - s) / np.sqrt(1 + np.minimum((CHEST_SIDE(z + 1) - s)**2, 4))


def chest(x, y, z):
    f = smax(ribs(x, y, z), shoulders(x, y, z), 4 + 18 * from_collar(x, y))  # crisp at the collar
    return smax(f, chest_side(x, z) - 1, 7 + 11 * sstep((Z(217) - z) / 50))  # crisp on the shoulder, round towards the arm


# --- Neck and head -----------------------------------------------------------------------------------------------------

NECK_WIDTH = rows({120:16.5,150:17,160:17.3,172:17.9,184:18.2,190:19.2,193:20.3,196:22,200:23.4,206:24,212:24,230:24})
nape = Loft(0., NECK_WIDTH, mirrored(NECK_WIDTH),
            cols({120:1124,150:1122,160:1121,172:1121.4,178:1122.5,184:1123.7,190:1125,196:1126,202:1126.6,208:1126.6,212:1127.5,230:1132}),
            cols({120:1152,140:1155.5,154:1157.4,160:1158.2,166:1159,172:1160,178:1161.7,184:1163.7,190:1166.2,194:1167.8,197:1168,202:1166.5,208:1164,230:1158}, 3), .55, 2.1, 2.2)
HEAD = 0., float(Y(1146)), float(Z(147))
JAW = par({1080:180.2,1100:179.8,1104:179.4,1110:178,1115.5:175.6,1122:172.4,1127:169.4,1132:166,1135:163,1137.5:160.4,1141:158.4,1145:157.6,1158:157.2,1180:157.2})
def jaw_seam(x, y): return Z(JAW(y / K + MIDDLE))


NECK_BALL = 0., float(Y(1140)), float(Z(152))
def neck_core(x, y, z): return smin(nape(x, y, z) + 4.5, egg(x, y, z, NECK_BALL, (13 * K, 14 * K, 13 * K), 2.5), 6)


CROWN = 89.9
HEAD_WIDTH = Dome(CROWN, {89.9:0,91:8.3,94:16.1,97:20.7,100:23.9,103:26.5,106:28.3,109:29.8,112:31,115:31.8,118:32.3,121:32.7,124:32.8,127:32.8,130:32.6,133:32.2,136:31.7,139:30.9,142:30,145:29.1,148:28.1,151:27,154:25.7,157:24.3,160:23,163:21.6,166:19.9,169:17.7,172:15.1,175:12,177:9.7,178.5:7.8,180:5.8,186:3}, False, .12)
FACE = Dome(CROWN, {89.9:1136.5,91:1125.5,94:1115.9,97:1110.1,100:1106,103:1102.5,106:1100,109:1097.7,112:1095.9,115:1094.3,118:1093.2,121:1092.3,124:1091.6,127:1091.2,130:1090.9,133:1091,136:1091.4,139:1092,142:1092.8,145:1093.6,148:1094.2,151:1094.8,154:1095.3,157:1095.7,160:1096.2,163:1096.9,166:1097.6,169:1098.3,172:1099.1,175:1100,178:1101.4,180:1103,186:1106}, True, .12)
SKULL_BACK = Dome(CROWN, {89.9:1136.5,91:1147.5,94:1155.7,97:1160.1,100:1163.7,103:1166.1,106:1168,109:1169.6,112:1170.6,115:1171.4,118:1171.8,121:1171.9,124:1171.8,127:1171.6,130:1171,133:1170.3,136:1168.9,139:1167.6,142:1165.9,145:1164,148:1161.8,151:1159.6,154:1157.9,158:1156.8,163:1154,168:1147,172:1138,178:1126,186:1118}, True, .12)
skull = Loft(0., HEAD_WIDTH, mirrored(HEAD_WIDTH), FACE, SKULL_BACK,
             rows({89.4:.5/K,110:.57/K,130:.58/K,150:.58/K,160:.52/K,166:.47/K,172:.4/K,178:.33/K,186:.3/K}, 3), 2.35, 2.1)


def head(x, y, z):
    crown = ((z - Z(CROWN) + K * ((x / K)**2 / 62 + (y / K + MIDDLE - 1136.5)**2 / 112))
             / np.sqrt(1 + (x / K / 31)**2 + ((y / K + MIDDLE - 1136.5) / 56)**2))
    return smax(smax(skull(x, y, z), crown + .6, 3), .5 - above(jaw_seam, x, y, z), 1)


# --- Arms --------------------------------------------------------------------------------------------------------------

ARM_TOP = 215.2
ARM_OUT = Dome(ARM_TOP, {215.2:72.5,216:76,217.5:79,220:82.4,224:86.6,228:89.3,232:91.3,240:93.6,248:94.7,256:94.9,264:94.5,272:94.2,280:94.8,288:96,296:97.1,304:98.1,312:98.6,320:98.9,328:99,336:99.4,344:100.2,350:100.9,356:102.4,360:104.1,368:106,376:107.7,384:108.8,392:109.3,400:109.5,408:109.3,416:108.9,424:108.5,432:108.2,440:108.2,448:108.2,456:108.6,464:109.4,472:110.4,480:110.8}, False)
ARM_IN = Dome(ARM_TOP, {215.2:72.5,216:67,217.5:64,220:61,224:58.5,228:57,232:56,240:55.5,248:56,256:57.5,264:59.8,272:61.4,280:62.4,288:63,296:63.7,304:64.6,312:65.9,320:67.6,328:69.6,336:71.6,344:73.3,352:74.8,357:75.4,360:75.4,368:75.3,376:75,384:75.2,392:76.3,400:77.9,408:79.9,416:82.1,424:84.1,432:85.9,440:87.6,448:88.9,456:90,464:90.8,472:90.4,480:90.2}, False)
ARM_FRONT = Dome(ARM_TOP, {215.2:1154,216:1147.5,217.5:1144,220:1140.3,224:1136.7,228:1133.8,232:1131.7,236:1130.2,240:1129.4,248:1129.2,256:1130.8,264:1133,272:1134.7,280:1135,288:1135,296:1135.2,304:1135.4,312:1135.7,320:1136.1,328:1136.8,336:1137.5,344:1138,352:1138.3,357:1138.4,362:1137.3,368:1136,376:1134.4,384:1133,392:1131.8,400:1130.7,408:1129.6,416:1128.6,424:1127.6,432:1126.5,440:1125.4,448:1124.3,456:1123,464:1121.6,472:1120.3,480:1119.8}, True)
ARM_BACK = Dome(ARM_TOP, {215.2:1154,216:1161.5,217.5:1165,220:1168.3,224:1172.1,228:1174.6,232:1176.3,236:1177.4,240:1178,248:1178.1,256:1177.1,264:1175.3,272:1173.6,280:1173,288:1172.9,296:1172.8,304:1172.4,312:1171.6,320:1170.7,328:1169.8,336:1169,344:1168.7,352:1168.6,357:1168.4,362:1168,368:1168.5,376:1168,384:1167.1,392:1166.1,400:1165,408:1162.6,416:1159.3,424:1156.5,432:1153.6,440:1151.3,448:1148.9,456:1146.7,464:1144.9,472:1143.4,480:1142.6}, True)
# Real forearms hang their fullness under the bone, so a little of the sheet's has moved from the front to the back.
arm = Loft(lambda z: (ARM_OUT(z) + ARM_IN(z)) / 2, ARM_OUT, ARM_IN, ARM_FRONT, ARM_BACK, .5, 2.15, 2.2)

ELBOW = 88.8 * K, float(Y(1153.6)), float(Z(356))
WRIST, WRIST_SIZE = (100.4 * K, float(Y(1131.3)), float(Z(474))), (19, 22, 20)
ELBOW_DISC, ELBOW_DRUM = 26, 29  # radius of the brass and of the black hinge
ELBOW_CAP, ELBOW_CAP_WIDE, ELBOW_CAP_THICK, ELBOW_CAP_TURN = 40, 43, 3.5, .5  # like the kneecap's
def wrist_seam(x, y): return Z(473.9 + .2 * (y - WRIST[1]) / K - .09 * (x - WRIST[0]) / K)  # flat, like the sheet's close view


def off_shoulder(y, z): return np.hypot(y - SHOULDER[1], z - SHOULDER[2])


def off_elbow(x, y, z):
    """Across, forward and up from the hinge."""
    up = z - ELBOW[2]
    return x - ELBOW[0], ELBOW[1] - y, up * np.where(up > 0, STRETCH["shoulder"], STRETCH["elbow"])


def limb(x, y, z):
    """The arm, centred on its hinge at the elbow and thinner behind it, under the elbow's cap."""
    near = np.abs(z - ELBOW[2])
    centre = (ARM_OUT(z) + ARM_IN(z)) / 2 - ELBOW[0]
    return arm(x + centre * (1 - sstep((near - 30) / 70)), y, z) + 5.5 * (1 - sstep((near - 26) / 50)) * sstep((y - ELBOW[1] - 6) / 22)


def upper_arm(x, y, z):
    """Its end is round about the shoulder's axis, so it turns inside the chest's arch. Its inside clears the ribs."""
    across, far = np.maximum(x - 160, 0) / 53, np.hypot(y - SHOULDER[1], np.maximum(z - SHOULDER[2], 0)) / 53
    cap = 53 * ((across**2.4 + far**2.4 + 1e-9) ** (1 / 2.4) - 1) - 40 * sstep((SHOULDER[2] - 10 - z) / 60)
    return smax(smax(limb(x, y, z), cap, 6), 143.5 - x, 10)


def forearm(x, y, z): return limb(x, y, z)


def shoulder_core(x, y, z):
    """The black ball at the end of the arm."""
    return smin(section(x - 142, off_shoulder(y, z), 30, 26, 44, 44, 2.4, 2.4), smax(upper_arm(x, y, z) + SHELL + 2.5, 0 * x + z - SHOULDER[2] - 60, 8), 8)


def shoulder_socket(x, y, z):
    """The black hollow in the chest that it turns in."""
    return smax(chest(x, y, z) + SHELL + 2.5, section(x - 145, off_shoulder(y, z), 50, 44, 66, 66, 3, 3), 8)


def elbow_drum(x, y, z, less=0):
    across, forward, up = off_elbow(x, y, z)
    return section(across, np.hypot(forward * np.where(forward > 0, 1, 1.3), up), 28.5 - less, 28.5 - less, ELBOW_DRUM - less, ELBOW_DRUM - less, 4, 4)


def elbow_core(x, y, z): return smin(elbow_drum(x, y, z), smax(upper_arm(x, y, z) + SHELL + 2.5, ELBOW[2] - 4 - z, 10), 10)
def forearm_core(x, y, z): return smin(elbow_drum(x, y, z, 1), smax(forearm(x, y, z) + SHELL + 2.5, np.maximum(z - ELBOW[2] + 6, ELBOW[2] - 80 - z), 10), 10)


def elbow_cap(x, y, z):
    across, forward, up = x - ELBOW[0], ELBOW[1] - y, z - ELBOW[2]
    return section(across, np.hypot(forward, up), ELBOW_CAP_WIDE, ELBOW_CAP_WIDE, ELBOW_CAP, ELBOW_CAP, 2.8, 2.8)


def wrist_core(x, y, z): return smin(egg(x, y, z, WRIST, WRIST_SIZE, 2), smax(forearm(x, y, z) + SHELL - 1, WRIST[2] + 4 - z, 6), 6)
def ankle_core(x, y, z): return smin(egg(x, y, z, ANKLE, (11.5 * K, 15 * K, 23 * K), 2.4), smax(leg(x, y, z) + SHELL + 1, ANKLE[2] + 24 - z, 8), 8)


# Seen as the arm hangs. The upper arm's edge runs over the brass and lowest behind. The forearm's leaves room in front for the bend.
ELBOW_HEM = both([(0, 35, 29), (14, 33, 28.5), (26, 23, 27), (31, 9, 30), (31, -6, 30), (29, -18, 24), (22, -25, 13), (12, -28.5, 5), (0, -29.5, 3)], 16, ELBOW, (STRETCH["shoulder"], STRETCH["elbow"]))
FOREARM_HEM = both([(0, 35, -38), (14, 33, -37), (26, 23, -33), (33, 9, -31), (33, -6, -30.5), (30, -18, -25), (22, -25, -14), (12, -28.5, -5), (0, -29.5, -3)], 16, ELBOW, (STRETCH["shoulder"], STRETCH["elbow"]))


# --- Hands -------------------------------------------------------------------------------------------------------------
# A right hand, wrist at the origin: x to the fingertips, y to the thumb and z out of the back. The knuckles have to bend
# without a seam, so the palm carries the first phalanx of every finger as one skinned mesh. The rest are rigid pieces.

FINGERS = {"I": "index", "M": "middle", "R": "ring", "P": "little"}
SIZE = {"I": 1., "M": 1.03, "R": .98, "P": .88}
KNUCKLE = {"I": (98, 28.5, 3), "M": (104, 9.8, 6), "R": (98, -9.3, 4.5), "P": (88, -27.5, 0)}
PHALANX = {"I": (49, 29, 25.5), "M": (53, 32.5, 27), "R": (49.5, 31, 26.5), "P": (40.5, 24.5, 24), "T": (55, 36.5, 31)}
THUMB_ROOT = np.array([27, 19, -15.])
THUMB, FIRST, SECOND, GAP, WALL = 7.8, 6.95, 5.3, .4, .42  # joint radii, the seams and the sleeves around them
CUTS = 3.6, 1.4, -1.6  # how far the sleeves of the middle, end and thumb joints are cut back
# Degrees: spread, knuckle, middle and end joint. The thumb has yaw, pitch and roll at its root, then two joints.
REST = {"I": (8, 2, 24, 16), "M": (3, 3, 26, 9), "R": (-3, 4, 28, 9), "P": (-12, 5, 30, 11), "T": (24, 11, -60, -2, 10)}
HANGING = {"I": (-13.5, 13, 33, 9), "M": (-11.5, 13, 32, 8), "R": (-8, 14, 32, 9), "P": (-3.5, 15, 31, 10), "T": (0, 22.5, -42, -15, 3)}


def turn(axis, degrees):
    """A rotation matrix about x, y or z."""
    c, s, i = np.cos(np.radians(degrees)), np.sin(np.radians(degrees)), "xyz".index(axis)
    R = np.eye(3)
    j, k = (i + 1) % 3, (i + 2) % 3
    R[j, j], R[j, k], R[k, j], R[k, k] = c, -s, s, c
    return R


def frame(R, at):
    M = np.eye(4)
    M[:3, :3], M[:3, 3] = R, at
    return M


def finger_frames(angles):
    """Every joint of a hand as a matrix in the hand's own frame."""
    out = {}
    for f, a in angles.items():
        if f == "T":
            at, R, bends = THUMB_ROOT, turn("z", a[0]) @ turn("y", a[1]) @ turn("x", a[2]), a[3:]
        else:
            at, R, bends = np.array(KNUCKLE[f], float), turn("z", a[0]) @ turn("y", a[1]), a[2:]
        for i in range(3):
            out[f + str(i + 1)] = frame(R, at)
            at = at + R[:, 0] * PHALANX[f][i]
            if i < 2:
                R = R @ turn("y", bends[i])
    return out


BUILT = finger_frames(REST)
TIP = np.linalg.inv(BUILT["T2"]) @ BUILT["T3"]  # the thumb's last joint inside its own piece


def local(M, x, y, z):
    d = x - M[0, 3], y - M[1, 3], z - M[2, 3]
    return [M[0, i] * d[0] + M[1, i] * d[1] + M[2, i] * d[2] for i in range(3)]


def along(xs, values, sigma=1.2): return Curve(xs, values, sigma, .2)


def tube(x, y, z, width, back, pad, n=2.1):
    """A round section swept along a bone."""
    w, d = width(x), back(x)
    s = width(x + .5) + back(x + .5) - w - d
    return section(y, -z, w, w, d, pad(x), n, n) / np.sqrt(1 + s * s)


PALM = [along(xs, v, 4) for xs, v in (
    ([-20, 0, 14, 40, 65, 88, 104, 120], [24.4, 24.4, 25.6, 30.5, 35.5, 37.4, 37.5, 35]),
    ([-20, 0, 14, 31, 59, 84, 100, 116], [24.4, 24.4, 25, 27, 32, 34.2, 33, 28]),
    ([-20, 0, 14, 40, 70, 92, 106, 120], [21.4, 21.4, 20.2, 17.4, 15.8, 14.2, 11.8, 8.8]),
    ([-20, 0, 14, 40, 65, 88, 104, 118], [21.4, 21.4, 20.8, 17.5, 14.5, 12.2, 10, 7.5]))]


def first_phalanx(f, x, y, z):
    s, L = SIZE[f], PHALANX[f][0]
    e = FIRST * s + GAP + WALL
    W = along([-6, 0, 12, 28, L-7, L+4], [9.4*s, 9.4*s, 9.2*s, 8.6*s, e, e])
    D = along([-6, 0, 14, 28, L-6, L+4], [8.5*s, 8.5*s, 8.2*s, 7.9*s, e+.05, e+.05])
    V = along([-6, 0, 12, 26, L-5, L+4], [8.4*s, 8.7*s, 8.7*s, 8.3*s, e, e])
    return tube(x, y, z, W, D, V)




def palm(x, y, z, thumb=True):
    right, left, back, pad = PALM
    f = section(y, -z, right(x), left(x), back(x), pad(x), 2.2, 2.3)
    f = smax(f, x - 113 + .01 * (y - 6)**2, 9)
    for k, r in zip("IMRP", (8.8, 9, 8.7, 7.8)):
        p = BUILT[k + "1"][:3, 3]
        f = smin(f, capsule(x, y, z, (34, p[1]*.7, p[2]*.5 + 1.5), p + (-2, 0, .5), 8.5, r), 10)
    # The ball of the thumb runs from inside the wrist to the thumb's seam, so its edge stays straight.
    a, b = BUILT["T1"][:3, 3], BUILT["T2"][:3, 3]
    d = b - a
    f = smin(f, smax(capsule(x, y, z, a - d*.12 + (0, -3, 2), a + d*(.7 if thumb else .4), 13.2, 9.6), 11 - x, 14), 20)
    if thumb:
        f = smin(f, capsule(x, y, z, a + d*.42 + (2, -5, 1), (59, 21, -6), 10, 9), 16)
        X, V, W = local(BUILT["T1"], x, y, z)
        f = smin(f, smax(smax(thumb_base(X, V, W), X - PHALANX["T"][0] - 20, .5), 12 - X, 10), 12)
    fingers = None
    for k in FINGERS:
        X, V, W = local(BUILT[k + "1"], x, y, z)
        t = smax(first_phalanx(k, X, V, W), -7 - X, 6)
        fingers = t if fingers is None else smin(fingers, t, 5)
    return smin(f, fingers, 8)


def thumb_base(x, y, z):
    e, xs = THUMB + GAP + WALL, [0, 20, PHALANX["T"][0] - 8, PHALANX["T"][0] + 4]
    return tube(x, y, z, along(xs, [12, 11, e+.1, e]), along(xs, [12, 10.6, e, e]), along(xs, [12, 11, e+.2, e]))


def fingertip(L, a, w, d, v, start):
    """Width, back and pad of a last phalanx: from its joint's radius to its own section, then a round end."""
    t = np.arange(-6, L + 6, .2)
    end, blend = np.sqrt(np.maximum(1 - np.clip((t - start) / (L - start), 0, 1)**2.1, 0)), sstep(t / start)
    return [lambda x, r=r: np.maximum(np.interp(x, t, (a + (r - a) * blend) * end), .12) for r in (w, d, v)]


def middle_phalanx(k):
    s, L = SIZE[k], PHALANX[k][1]
    a, e, xs = FIRST * s, SECOND * s + GAP + WALL, [-6, 0, 8, L*.55, L-5, L+4]
    W, D, V = along(xs, [a, a, a*1.02, 6.7*s, e, e]), along(xs, [a, a, a*.99, 6.4*s, e, e]), along(xs, [a, a, a*1.03, 6.85*s, e, e])
    return lambda x, y, z: smin(np.maximum(tube(x, y, z, W, D, V), -x), ball(x, y, z, (0, 0, 0), a), .4)


def last_phalanx(k):
    s, L = SIZE[k], PHALANX[k][2]
    a = SECOND * s
    shape = fingertip(L, a, 5.35*s, 4.6*s, 5.6*s, L*.44)
    return lambda x, y, z: smin(np.maximum(np.maximum(tube(x, y, z, *shape), x - L), -x), ball(x, y, z, (0, 0, 0), a), .4)


def thumb(x, y, z):
    """The thumb past its seam, one skinned piece that bends once more."""
    _, L1, L = PHALANX["T"]
    a, xs = THUMB, [-4, 0, 10, L1*.6, L1, L1+6]
    f = tube(x, y, z, along(xs, [a, a, 7.8, 7.5, 7.7, 7.7]), along(xs, [a, a, 7.6, 7.2, 7.4, 7.2]), along(xs, [a, a, 7.9, 7.7, 7.5, 7.5]))
    f = smax(np.maximum(f, -x), x - L1, 3)
    X, V, W = local(TIP, x, y, z)
    tip = smax(np.maximum(tube(X, V, W, *fingertip(L, 7.6, 6.9, 5.6, 6.7, L*.46), 2.2), X - L), -X, 3)
    f = smin(smin(f, tip, 3), ball(x, y, z, TIP[:3, 3], 7.2), 2)
    return smin(f, ball(x, y, z, (0, 0, 0), a), .4)


def palm_weights(p):
    """How far each point of the palm follows the first phalanges, so the knuckles bend as one skin."""
    offsets, spans = [], []
    for f in FINGERS:
        a, b, r = BUILT[f + "1"][:3, 3], BUILT[f + "2"][:3, 3], BUILT[f + "2"][:3, 0]
        offsets.append(local(BUILT[f + "1"], *p.T)[0])
        near = 1e9
        for a, b in ((a, b), (b, b + r * 6)):
            t = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
            near = np.minimum(near, np.linalg.norm(p - a - t[:, None] * (b - a), axis=1))
        spans.append(near)
    spans = np.stack(spans, 1)
    share = np.exp(-(spans - spans.min(1, keepdims=True)) / 1.8)
    share /= share.sum(1, keepdims=True)
    w = {}
    for i, f in enumerate(FINGERS):
        close = np.exp(-np.maximum(spans[:, i] - 10.5, 0)**2 / (2 * 5.5**2))
        w[f + "1"] = sstep((offsets[i] + 11) / 22) * (close + (1 - close) * sstep((offsets[i] - 8) / 16)) * share[:, i]
    X, V, W = local(BUILT["T1"], *p.T)
    around = np.exp(-np.maximum(np.sqrt(V**2 + W**2) - 12.5, 0)**2 / (2 * 7.5**2))
    w["T1"] = sstep((X - 2) / 34) * around * (1 - np.clip(sum(w.values()), 0, 1))
    w["hand"] = np.clip(1 - sum(w.values()), 0, 1)
    return w


def thumb_weights(p):
    t = sstep((local(TIP, *p.T)[0] + 7) / 14)
    return {"T2": 1 - t, "T3": t}


# --- Bends -------------------------------------------------------------------------------------------------------------
# Almost every piece is rigid and hangs from one bone. These few bend like skin, and every point's share of each joint depends
# only on where it stands.

HINGE = HIP  # turning anywhere else makes the thigh longer when he sits


def chain(joints, *turns):
    """Shares for a row of joints from how far each one after the first has taken over."""
    w, left = {}, 1.
    for joint, t in zip(joints[:0:-1], turns[::-1]):
        w[joint], left = left * t, left * (1 - t)
    return {joints[0]: left, **w}


def forearm_bends(p):
    """An elbow only hinges. The forearm turns the hand over by twisting along its length, and its thick end stays put."""
    along = (ELBOW[2] - p[:, 2]) / (ELBOW[2] - WRIST[2])
    return chain(("elbow", "twist"), sstep((along - .2) / .7))


BENDS = {"Forearm": forearm_bends, "Palm": palm_weights, "Thumb": thumb_weights}  # the rest are rigid


# --- Joints ------------------------------------------------------------------------------------------------------------
# One armature. The body's bones stand upright, so in the glTF every one of them rests without a rotation.

SIDES = {"L": 1, "R": -1}
FLIP, FLIP_HAND = np.diag([-1., 1, 1, 1]), np.diag([1., -1, 1, 1])
UPRIGHT = np.array([[1., 0, 0], [0, 0, -1], [0, 1, 0]])  # bone axes in the figure's frame
FORWARD = np.array([[0., 1, 0], [-1, 0, 0], [0, 0, 1]])  # and in a finger's, whose bone runs along x
SPINE = {"pelvis": (0, *HINGE[1:]), "waist": (0, float(Y(1131)), float(Z(376))), "chest": (0, float(Y(1134)), float(Z(334))),
         "neck": (0, float(Y(1149)), float(Z(207))), "head": HEAD}
LIMBS = {"shoulder": ("chest", SHOULDER), "elbowcap": ("shoulder", ELBOW), "elbow": ("shoulder", ELBOW), "twist": ("elbow", ELBOW), "hand": ("twist", WRIST),
         "hip": ("pelvis", HINGE), "kneecap": ("hip", KNEE), "knee": ("hip", KNEE), "ankle": ("knee", ANKLE)}


def named(joint):
    """I2 to index2."""
    return joint if joint in LIMBS else {**FINGERS, "T": "thumb"}[joint[0]] + joint[1]


def sided(M, side):
    """A right hand's frame in the world, or its reflection for the left."""
    return FLIP @ M @ FLIP_HAND if side == "L" else M


def hanging_wrist():
    """The right hand beside the thigh: fingers down, thumb forward."""
    x = np.array([.025, -.17, -.985])
    x /= np.linalg.norm(x)
    z = np.array([-1., 0, 0]) - x * -x[0]
    z /= np.linalg.norm(z)
    return frame(np.stack([x, np.cross(z, x), z], 1), (-WRIST[0], *WRIST[1:]))


def rest_joints():
    """{bone: (parent, matrix)} for the standing figure the pieces are built in."""
    out, parent = {}, None
    for name, at in SPINE.items():
        out[name], parent = (parent, frame(np.eye(3), at)), name
    for side, s in SIDES.items():
        for name, (parent, at) in LIMBS.items():
            M = sided(hanging_wrist(), side) if name == "hand" else frame(np.eye(3), (s * at[0], *at[1:]))
            out[f"{name}.{side}"] = parent if parent in SPINE else f"{parent}.{side}", M
        for joint, M in BUILT.items():
            parent = "hand" if joint[1] == "1" else named(joint[0] + str(int(joint[1]) - 1))
            out[f"{named(joint)}.{side}"] = f"{parent}.{side}", sided(hanging_wrist() @ M, side)
    return out


SHEET = rest_joints()


# --- Lengths -----------------------------------------------------------------------------------------------------------
# The sheet gets his limbs wrong: knees and ankles too high, hands too long and feet too short. His arms, hands and feet get
# the lengths they have on slim men of 1.80 m in ANSUR II. The owner chose shorter legs, which make him 1.75 m tall. Every
# thickness stays the sheet's.

LOWER = {"pelvis": 25, "waist": 16}  # the trunk takes up what the legs lose, between the hem and the hips
FOOT = 1.14  # from heel to toe
AFTER = {"shoulder": "elbow", "elbow": "hand", "twist": "hand", "hip": "knee", "knee": "ankle"}


def moved(bone, p):
    """Points that follow one bone, from the sheet's lengths to his own."""
    name, _, side = bone.partition(".")
    at, to = SHEET[bone][1][:3, 3], JOINTS[bone][1][:3, 3]
    if name in SPINE or name in ("kneecap", "elbowcap"):
        return p + to - at
    axis = SHEET[bone][1][:3, 0] if is_hand(bone) else (0, 0, -1.) if name == "ankle" else SHEET[f"{AFTER[name]}.{side}"][1][:3, 3] - at
    axis = np.array(axis) / np.linalg.norm(axis)
    out = p + to - at + (STRETCH["hand" if is_hand(bone) else name] - 1) * np.maximum((p - at) @ axis, 0)[:, None] * axis
    if name == "ankle":
        out[:, 1] += (FOOT - 1) * (p[:, 1] - at[1]) * sstep((Z(834) - p[:, 2]) / 50)
    return out


def own_joints():
    for bone, (parent, M) in SHEET.items():
        JOINTS[bone] = parent, M.copy()
        at = M[:3, 3] - (0, 0, LOWER.get(bone, 0)) if bone in SPINE else moved(parent, M[None, :3, 3])[0]
        JOINTS[bone][1][:3, 3] = at


def fit(name, joint, p):
    """A piece's points in its own frame, brought to his lengths. Each follows the bones it bends with."""
    hand = joint not in SPINE and is_hand(f"{named(joint)}.R")
    if hand:
        old, new = (J[f"{named(joint)}.R"][1] for J in (SHEET, JOINTS))
        world = p @ old[:3, :3].T + old[:3, 3]
    else:
        world = p
    shares = BENDS[name](p) if name in BENDS else {joint: np.ones(len(p))}
    total = sum(shares.values())
    out = sum((w / total)[:, None] * moved(j if j in SHEET else f"{named(j)}.{'R' if hand else 'L'}", world) for j, w in shares.items())
    return (out - new[:3, 3]) @ new[:3, :3] if hand else out


def unfit(name, joint, p):
    """The way back, to where the sheet's measurements hold."""
    q = p.copy()
    for _ in range(12):
        q += p - fit(name, joint, q)
    return q


def hand_frames(angles):
    """The joints of a hand at his own lengths."""
    out, s = finger_frames(angles), STRETCH["hand"]
    for f in angles:
        a, b, c = (out[f + i][:3, 3].copy() for i in "123")
        out[f + "1"][:3, 3] = a * (s, 1, 1)
        out[f + "2"][:3, 3] = out[f + "1"][:3, 3] + s * (b - a)
        out[f + "3"][:3, 3] = out[f + "2"][:3, 3] + s * (c - b)
    return out


def is_hand(bone): return bone.split(".")[0] not in SPINE and bone.split(".")[0] not in {*LIMBS} - {"hand"}


JOINTS = {}
own_joints()


def bone_matrix(M, bone):
    out = M @ frame(FORWARD if is_hand(bone) else UPRIGHT, (0, 0, 0))
    out[:3, 3] /= 1000
    return out


def pose(posed, frame=None):
    """Move every bone to a matrix in the figure's frame, in millimetres, and key it at a frame if there is one. Bones left
    out follow their parent."""
    rig, posed = bpy.data.objects["Pianist"], dict(posed)
    for bone, (parent, rest) in JOINTS.items():
        if bone not in posed:
            posed[bone] = posed[parent] @ np.linalg.inv(JOINTS[parent][1]) @ rest if parent else rest
        R, P = bone_matrix(rest, bone), bone_matrix(posed[bone], bone)
        if parent:
            R = np.linalg.inv(bone_matrix(JOINTS[parent][1], parent)) @ R
            P = np.linalg.inv(bone_matrix(posed[parent], parent)) @ P
        joint = rig.pose.bones[bone]
        last = joint.rotation_quaternion.copy()
        joint.matrix_basis = Matrix((np.linalg.inv(R) @ P).tolist())
        if frame:
            turned = joint.rotation_quaternion.copy()
            turned.make_compatible(last)  # so that it turns the short way round
            joint.rotation_quaternion = turned
            for channel in ("location", "rotation_quaternion"):
                joint.keyframe_insert(channel, frame=frame, group=bone)
    bpy.context.view_layer.update()
    return posed


def hand_pose(side, wrist, angles):
    """The bones of one hand, from its wrist as a right hand's matrix and its finger angles."""
    out = {f"hand.{side}": sided(wrist, side)}
    out.update({f"{named(j)}.{side}": sided(wrist @ M, side) for j, M in hand_frames(angles).items()})
    return out


def standing():
    """On his feet, brought down onto the floor from where his legs leave him."""
    down = frame(np.eye(3), (0, 0, -JOINTS["ankle.L"][1][2, 3] - surface_of("Foot.L")[:, 2].min()))
    posed = {"pelvis": JOINTS["pelvis"][1], **{k: M for side in SIDES for k, M in hand_pose(side, JOINTS["hand.R"][1], HANGING).items()}}
    return {bone: down @ M for bone, M in posed.items()}


# --- At the piano ------------------------------------------------------------------------------------------------------
# Heights and distances are Sonata's own, in its world's millimetres: y is the distance from the keyboard's hidden end
# toward the player. The angles come from the sheet's seated view.

SEAT, KEYS = 480, 715.7  # the bench and the naturals' tops
LEAN = {"pelvis": 3, "waist": 6, "chest": 23, "neck": 21, "head": 27}  # degrees forward from the standing figure
SITTING = 0, 606, SEAT + 68  # the hip hinges
BENCH = 166 + 294 + 200  # the middle of the seat: the front of the naturals, the gap behind them and half the seat's depth
# Each hand: the wrist's place, its yaw toward the thumb and droop, and the naturals under its five fingers, counted
# from A0 and thumb first. The right hand rests on C5 to G5 and the left on G3 to C3.
HANDS = {"R": ((-152, 300, 771), -4, -2, (30, 31, 32, 33, 34)), "L": ((176, 300, 771), -4, -2, (20, 19, 18, 17, 16))}
CURVED = {"T": (24, 0, -58, -4, 6), "I": (8, 0, 42, 28), "M": (2, 0, 47, 27), "R": (-4, 0, 45, 24), "P": (-12, 0, 34, 16)}
NATURAL, TOUCH = 23.56, 106  # the width of a natural, and how far out the middle finger lands on it
ASIDE = {"M": 3, "R": -3}  # clear of the sharps beside them
FEET = {"R": ((-104, 118), None, 4), "L": ((112, 215), 0, 10)}  # ankle, pitch, turn out. The right one lies on the pedal
# The right pedal at rest, from the piano's own mesh: its sides, and the height of its top at each distance from the keyboard.
PEDAL_SIDES, PEDAL_TOP = (-134, -90), ([-100, -90, -80, -70, -60, -50, -40, -30], [69.2, 69.1, 69.9, 70.2, 70.2, 69.8, 68.9, 66.3])


def basis(along, across):
    along = unit(along)
    across = unit(across - along * (across @ along))
    return np.stack([along, across, np.cross(along, across)], 1)


def swung(rest, posed):
    """The rotation that carries one pair of directions onto another."""
    return basis(*posed) @ basis(*rest).T


def partly(A, B, share):
    """A turn part of the way from one bone's to another's."""
    a, b = (Matrix(M[:3, :3].tolist()).to_quaternion() for M in (A, B))
    return np.array(a.slerp(b, share).to_matrix())


def reach(root, joints, target, bend):
    """Two bones from a joint to a target. `bend` is the side the middle joint moves to."""
    a, b, c = (np.array(j, float) for j in joints)
    upper, lower, way = np.linalg.norm(b - a), np.linalg.norm(c - b), target - root
    far = min(np.linalg.norm(way), upper + lower - .01)
    way, out = unit(way), unit(bend - unit(way) * (bend @ unit(way)))
    x = (upper**2 - lower**2 + far**2) / (2 * far)
    middle = root + way * x + out * np.sqrt(max(upper**2 - x**2, 0))
    return middle, unit(np.cross(way, out))


def surface_of(name):
    """The points of a piece's surface in its own frame, in millimetres."""
    ob = bpy.data.objects[name]
    rig = ob.modifiers.get("Rig")
    if rig:
        rig.show_viewport = False
    shape = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    p = np.empty(len(shape.data.vertices) * 3, np.float32)
    shape.data.vertices.foreach_get("co", p)
    if rig:
        rig.show_viewport = True
    return p.reshape(-1, 3).astype(float) * 1000


def fingertips():
    """The surface of each fingertip in the frame of its last joint."""
    out = {f: surface_of(f"{FINGERS[f].title()}Tip.R") for f in FINGERS}
    end = TIP.copy()
    end[:3, 3] *= STRETCH["hand"]
    p = np.stack(local(end, *surface_of("Thumb.R").T), 1)
    out["T"] = p[p[:, 0] > 8]
    return out


def on_keys(side, tips):
    """One hand, as a right hand's matrix and finger angles, with every fingertip resting in the middle of its key."""
    at, yaw, droop, keys = HANDS[side]
    at, angles = np.array(at, float) * (-1 if side == "L" else 1, 1, 1), {k: list(a) for k, a in CURVED.items()}
    hand = frame(turn("z", yaw) @ np.array([[0., 1, 0], [-1, 0, 0], [0, 0, 1]]) @ turn("y", droop), at)
    contact = {}
    for _ in range(12):
        joints = hand_frames(angles)
        for f, key in zip(CURVED, keys):
            M = hand @ joints[f + "3"]
            tip = tips[f] @ M[:3, :3].T + M[:3, 3]
            touch, root = tip[tip[:, 2].argmin()], (hand @ joints[f + "1"])[:3, 3]
            contact[f] = touch
            length = np.linalg.norm(touch[:2] - root[:2])
            x = -abs(key - 25.5) * NATURAL - ASIDE.get(f, 0)
            angles[f][0] += np.degrees((x - touch[0]) / length)
            angles[f][1] += np.degrees((touch[2] - KEYS) / length)
            if f == "M":
                hand[1, 3] += TOUCH - touch[1]
    return hand, angles, contact


def on_pedal():
    """How far the right foot pitches up to lie on the pedal with its heel on the floor. Also where the heel and the sole
    touch, in the foot's own frame."""
    at, _, outward = FEET["R"]
    sole = surface_of("Foot.R")
    def tried(pitch):
        tread = turn("z", -outward) @ turn("x", pitch)
        p = sole @ tread.T
        heel = p[:, 2].argmin()
        p = p + (*at, -p[heel, 2])
        over = np.flatnonzero((p[:, 0] > PEDAL_SIDES[0]) & (p[:, 0] < PEDAL_SIDES[1]) & (p[:, 1] > PEDAL_TOP[0][0]) & (p[:, 1] < PEDAL_TOP[0][-1]))
        gap = p[over, 2] - np.interp(p[over, 1], *PEDAL_TOP)
        return gap.min(), sole[heel], sole[over[gap.argmin()]]
    high, low = -30., -8.
    for _ in range(24):
        pitch = (high + low) / 2
        high, low = (pitch, low) if tried(pitch)[0] > 0 else (high, pitch)
    return high, *tried(high)[1:]


def seated():
    out, parent, tips = {}, None, fingertips()
    for bone in SPINE:
        at = JOINTS[bone][1][:3, 3]
        place = np.array(SITTING, float) if parent is None else (out[parent] @ np.linalg.inv(JOINTS[parent][1]) @ [*at, 1])[:3]
        out[bone], parent = frame(turn("x", LEAN[bone]), place), bone
    for side, s in SIDES.items():
        mirror, lateral = np.array([s, 1, 1]), np.array([1., 0, 0])
        hip, knee, ankle, shoulder, elbow, wrist = (JOINTS[f"{j}.{side}"][1][:3, 3] for j in ("hip", "knee", "ankle", "shoulder", "elbow", "hand"))

        root = (out["pelvis"] @ np.linalg.inv(JOINTS["pelvis"][1]) @ [*hip, 1])[:3]
        at, pitch, outward = FEET[side]
        pitch = on_pedal()[0] if pitch is None else pitch
        tread = turn("z", s * outward) @ turn("x", pitch)
        at = np.array([*at, -(surface_of(f"Foot.{side}") @ tread.T)[:, 2].min()])  # standing on the floor
        middle, hinge = reach(root, (hip, knee, ankle), at, np.array([s * .12, -1, 1.]))
        hinge = hinge * np.sign(hinge[0])
        out[f"hip.{side}"] = frame(swung((knee - hip, lateral), (middle - root, hinge)), root)
        out[f"knee.{side}"] = frame(swung((ankle - knee, lateral), (at - middle, hinge)), middle)
        out[f"kneecap.{side}"] = frame(partly(out[f"hip.{side}"], out[f"knee.{side}"], KNEECAP_TURN), middle)
        out[f"ankle.{side}"] = frame(tread, at)

        root = (out["chest"] @ np.linalg.inv(JOINTS["chest"][1]) @ [*shoulder, 1])[:3]
        hand, fingers, _ = on_keys(side, tips)
        at = hand[:3, 3] * mirror * (-1, 1, 1)
        middle, hinge = reach(root, (shoulder, elbow, wrist), at, np.array([s * .25, 1, -1.]))
        hinge = hinge * np.sign(hinge[0])
        out[f"shoulder.{side}"] = frame(swung((elbow - shoulder, lateral), (middle - root, hinge)), root)
        out[f"elbow.{side}"] = frame(swung((wrist - elbow, lateral), (at - middle, hinge)), middle)
        out[f"elbowcap.{side}"] = frame(partly(out[f"shoulder.{side}"], out[f"elbow.{side}"], ELBOW_CAP_TURN), middle)
        # The outer side of the wrist turns up, with the back of the hand.
        out[f"twist.{side}"] = frame(swung((wrist - elbow, lateral * s), (at - middle, UP)), middle)
        out.update(hand_pose(side, hand, fingers))
    return out


IDLE, SEATED = 1, 40  # frames


def animate():
    """Stand him at the first frame and seat him at the last, with an even turn of every joint between them."""
    rig, scene, old = bpy.data.objects["Pianist"], bpy.context.scene, bpy.data.actions.get("Pianist")
    if old:
        bpy.data.actions.remove(old)
    scene.frame_start, scene.frame_end = IDLE, SEATED
    scene.frame_set(IDLE)
    pose(standing(), IDLE)
    pose(seated(), SEATED)
    action = rig.animation_data.action
    action.name = "Pianist"
    for curve in action.layers[0].strips[0].channelbag(rig.animation_data.action_slot).fcurves:
        for key in curve.keyframe_points:
            key.interpolation = "LINEAR"
    scene.frame_set(IDLE)


def place_bench():
    """Slide the app's bench to where he sits, in a file that has it as a prop. The piano stands right already."""
    bench = bpy.data.objects.get("Stage bench")
    if bench:
        across = [(bench.matrix_world @ Vector(corner)).y for corner in bench.bound_box]
        bench.location.y += BENCH / 1000 - (min(across) + max(across)) / 2


# --- Points on a surface -----------------------------------------------------------------------------------------------

UP = np.array([0., 0, 1])


def unit(v): return v / np.linalg.norm(v, axis=-1, keepdims=True)
def around(n, start=0.): return start + np.arange(n) * 360 / n
def flat(degrees): return np.stack([np.sin(np.radians(degrees)), -np.cos(np.radians(degrees)), 0 * degrees], 1)


def slope(solid, p, e=.05):
    return np.stack([(solid(*(p + s).T) - solid(*(p - s).T)) / (2 * e) for s in np.eye(3) * e], 1)


def onto(solid, p, steps=8):
    """Move points near a surface onto it."""
    for _ in range(steps):
        g = slope(solid, p)
        p = p - (solid(*p.T) / np.maximum((g * g).sum(1), .04))[:, None] * g
    return p


def cast(solid, origin, towards, far=260.):
    """Where rays from inside a solid leave it."""
    d = unit(np.asarray(towards, float))
    o, t = np.broadcast_to(origin, d.shape), np.linspace(0, far, 131)
    out = solid(*(o[:, None] + d[:, None] * t[:, None]).reshape(-1, 3).T).reshape(len(d), -1) > 0
    i = np.maximum(out.argmax(1), 1)
    lo, hi = t[i - 1], t[i]
    for _ in range(24):
        middle = (lo + hi) / 2
        past = solid(*(o + d * middle[:, None]).T) > 0
        lo, hi = np.where(past, lo, middle), np.where(past, middle, hi)
    return o + d * lo[:, None]


def level(solid, axis, degrees, field, low, high):
    """Where the columns around an axis cross field = 0, which grows with height."""
    lo, hi = np.full(len(degrees), float(low)), np.full(len(degrees), float(high))
    for _ in range(26):
        z = (lo + hi) / 2
        past = field(*cast(solid, axis(z), flat(degrees)).T) > 0
        lo, hi = np.where(past, lo, z), np.where(past, z, hi)
    return cast(solid, axis(z), flat(degrees))


def between(solid, axis, degrees, a, b, steps):
    """Rings between two loops around an axis."""
    return [cast(solid, axis(z), flat(degrees)) for z in (a[:, 2] + (b[:, 2] - a[:, 2]) * t for t in steps)]


def swing(d, pole, share):
    """Turn directions part of the way to a pole."""
    pole = unit(np.array(pole, float))
    c = np.clip(d @ pole, -1, 1)
    side, a = unit(d - c[:, None] * pole), (np.arccos(c) * (1 - share))[:, None]
    return pole * np.cos(a) + side * np.sin(a)


# --- Cages -------------------------------------------------------------------------------------------------------------

def circle(at, axis, radius, up, degrees):
    """Points around an axis, `up` along it from `at`."""
    a, top = np.radians(degrees)[:, None], unit(UP - axis * axis[2])
    return at + axis * up + radius * (np.sin(a) * np.cross(top, axis) + np.cos(a) * top)


class Cage:
    """Quads, the points the finished surface follows and the edges that stay crisp."""

    def __init__(self): self.p, self.q, self.crisp = np.zeros((0, 3)), [], []

    def add(self, points):
        self.p = np.vstack([self.p, points])
        return np.arange(len(self.p) - len(points), len(self.p))

    def bridge(self, a, b):
        for i in range(len(a)):
            j = (i + 1) % len(a)
            self.q.append((a[i], a[j], b[j], b[i]))

    def tube(self, loops, start=None, crisp=False):
        """Join loops in a row and return the last one. Crisp ones are creases, and so is their start."""
        for loop in loops:
            ring = self.add(loop)
            if start is not None:
                self.bridge(start, ring)
            for r in (start, ring) if crisp else ():
                self.crisp += zip(r, np.roll(r, -1))
            start = ring
        return start

    def cap(self, ring, place, corner):
        """Close a loop of 4k points with k by k quads. `corner` is the index of its first corner."""
        n, k = len(ring), len(ring) // 4
        ring = np.roll(ring, -corner)
        grid = np.zeros((k + 1, k + 1), int)
        for i in range(k + 1):
            grid[0, i], grid[i, k], grid[k, i], grid[i, 0] = ring[i], ring[k + i], ring[3*k - i], ring[(n - i) % n]
        u, v = np.meshgrid(np.arange(1, k) / k, np.arange(1, k) / k)
        P, u, v = self.p[grid], u[..., None], v[..., None]
        inner = ((1-v)*P[:1, 1:k] + v*P[k:, 1:k] + (1-u)*P[1:k, :1] + u*P[1:k, k:]
                 - (1-u)*(1-v)*P[0, 0] - u*(1-v)*P[0, k] - (1-u)*v*P[k, 0] - u*v*P[k, k])
        grid[1:k, 1:k] = self.add(place(inner.reshape(-1, 3))).reshape(k - 1, k - 1)
        self.patch(grid)

    def patch(self, grid):
        for r, c in np.ndindex(grid.shape[0] - 1, grid.shape[1] - 1):
            self.q.append((grid[r, c], grid[r, c + 1], grid[r + 1, c + 1], grid[r + 1, c]))

    def dome(self, solid, centre, ring, pole, loops, corner):
        """Close a loop over a dome around `centre`."""
        d, k = unit(self.p[ring] - centre), len(ring) // 4
        ring = self.tube([cast(solid, centre, swing(d, pole, i / (loops + k / 2))) for i in range(1, loops + 1)], ring)
        self.cap(ring, lambda p: cast(solid, centre, p - centre), corner)

    def core(self, solid, centre, loop, skin, inside, pole, loops, corner, thick=SHELL, deep=0):
        """The black part that closes the opening of a shell. It starts inside the shell's edge. `deep` adds a loop further in,
        where a dome would bulge too early."""
        n, w = edge(loop, skin, inside)
        rings = [loop + w * (LIP - 1) - n * (thick - 1)] + [loop + w * (LIP + 1) - n * deep] * (deep > 0)
        self.dome(solid, np.asarray(centre, float), self.tube(rings), pole, loops, corner)

    def shell(self, loop, skin, inside, thick=SHELL, turn=TURN):
        """The edge of a shell: its skin, a soft lip as thick as the shell and a short turn inwards. Returns the loop on the
        skin that the rest grows from."""
        n, w = edge(loop, skin, inside)
        first = self.tube([onto(skin, loop + w * LIP)])
        def lining(*p): return skin(*p) + thick
        self.tube([*(loop + w * .9 - n * deep for deep in (1, thick - 1)), *(onto(lining, loop + w * back - n * thick) for back in (LIP, turn) if back)], first)
        return first

    def seat(self, solid, at, axis, radius):
        """Open a round seat for a brass piece around the nearest point of the grid. The four quads that meet there make way
        for rings, so the loops around them lead into it. The porcelain rises into a soft lip that hugs the brass."""
        hub, after = np.linalg.norm(self.p - at, axis=1).argmin(), {}
        for f in self.q:
            if hub in f:
                i = f.index(hub)
                after[f[i - 3]], after[f[i - 2]] = f[i - 2], f[i - 1]
        ring = [next(iter(after))]
        while len(ring) < 8:
            ring.append(after[ring[-1]])
        self.p, self.q = np.delete(self.p, hub, 0), [tuple(i - (i > hub) for i in f) for f in self.q if hub not in f]
        self.crisp, ring = [tuple(i - (i > hub) for i in e) for e in self.crisp], np.array([i - (i > hub) for i in ring])
        d, wide = self.p[ring] - at, radius + SEAT_GAP
        top = unit(UP - axis * axis[2])
        a = np.degrees(np.unwrap(np.arctan2(d @ np.cross(top, axis), d @ top)))
        steps = np.sign(a[-1] - a[0]) * around(8)
        a = steps + (a - steps).mean()
        self.p[ring] = onto(solid, (self.p[ring] + circle(at, axis, wide * 2.6, 0, a)) / 2)  # rounder, so the rings lie evenly
        self.tube([*(onto(solid, circle(at, axis, wide + out, 0, a)) + axis * up for out, up in ((11, 0), (4.6, 0), (2.9, .8), (1, 1.1), (0, .3))),
                   circle(at, axis, wide, -SEAT_DEEP, a)], ring)

    def relax(self, free, solid=None, rounds=80):
        """Even out some points along the surface, or freely without one."""
        e, free = edges(np.array(self.q))[0], np.asarray(free)
        count = np.bincount(e.ravel(), minlength=len(self.p))[:, None].clip(1)
        for _ in range(rounds):
            total = np.zeros_like(self.p)
            np.add.at(total, e[:, 0], self.p[e[:, 1]])
            np.add.at(total, e[:, 1], self.p[e[:, 0]])
            even = (self.p[free] + (total / count)[free]) / 2
            self.p[free] = onto(solid, even, 2) if solid else even


def edges(q):
    """Every edge once, and how many quads share it."""
    e = np.sort(np.concatenate([q[:, [i, (i + 1) % 4]] for i in range(4)]), 1)
    return np.unique(e, axis=0, return_counts=True)


def outward(p, q, solid):
    """Give all quads one winding, facing out of the solid. Parts that hang together turn together."""
    q, owners = [list(f) for f in q], {}
    for i, f in enumerate(q):
        for a, b in zip(f, f[1:] + f[:1]):
            owners.setdefault((min(a, b), max(a, b)), []).append(i)
    part = np.full(len(q), -1)
    for first in range(len(q)):
        stack = [] if part[first] >= 0 else [first]
        part[stack] = first
        while stack:
            i = stack.pop()
            f = q[i]
            for a, b in list(zip(f, f[1:] + f[:1])):
                for j in owners[min(a, b), max(a, b)]:
                    if part[j] < 0:
                        g = q[j]
                        if (a, b) in zip(g, g[1:] + g[:1]):
                            g.reverse()
                        part[j] = first
                        stack.append(j)
    q = np.array(q)
    c = p[q]
    near = np.abs(solid(*c.mean(1).T)) < 2
    facing = (np.cross(c[:, 2] - c[:, 0], c[:, 3] - c[:, 1]) * slope(solid, c.mean(1))).sum(1)
    for k in np.unique(part):
        mine = part == k
        if facing[mine & near if (mine & near).sum() * 2 > mine.sum() else mine].sum() < 0:
            q[mine] = q[mine, ::-1]
    return q


def cage(p, q, crisp):
    """Move the control points out until their Catmull-Clark surface follows the given ones.

    One correction is enough for that. Solving on would make the surface pass through every point, and it would ripple
    wherever a short span meets a long one."""
    e, shared = edges(q)
    rim = np.unique(np.concatenate([e[shared == 1], np.sort(np.array(crisp, int).reshape(-1, 2), 1)]), axis=0)
    n = np.bincount(e.ravel(), minlength=len(p))[:, None].astype(float)
    border = np.zeros(len(p), bool)
    border[rim] = True
    assert not len(rim) or (np.bincount(rim.ravel())[np.unique(rim)] == 2).all(), "creases have to be closed loops"

    def limit(c):
        E, F, R = np.zeros_like(c), np.zeros_like(c), np.zeros_like(c)
        for pairs, out in ((e, E), (np.concatenate([q[:, [0, 2]], q[:, [1, 3]]]), F), (rim, R)):
            np.add.at(out, pairs[:, 0], c[pairs[:, 1]])
            np.add.at(out, pairs[:, 1], c[pairs[:, 0]])
        return np.where(border[:, None], (4*c + R) / 6, (n*n*c + 4*E + F) / (n * (n + 5)))
    return 2 * p - limit(p)


def edge(loop, skin, inside):
    """The outward normal along a piece's edge, and the way back over its skin."""
    along = unit(np.roll(loop, -1, 0) - np.roll(loop, 1, 0))
    n = unit(slope(skin, loop))
    w = unit(np.cross(n, along))
    return n, w * np.sign(((np.asarray(inside, float) - loop) * w).sum(1).mean())


# --- The body ----------------------------------------------------------------------------------------------------------

def waistline():
    """The pelvis's upper edge."""
    return level(trunk, trunk.axis, around(32), lambda *p: above(waist_hem, *p), Z(370), Z(301))


def waist_core_cage():
    c = Cage()
    c.core(waist_core, (0, Y(1131), Z(345)), waistline(), trunk, (0, 0, 0), UP, 2, 4)
    return c, waist_core


def chest_core_cage():
    """Seen from inside."""
    c = Cage()
    c.core(chest_core, (0, Y(1131), Z(325)), hemline(), chest, (0, 0, 2000), UP, 2, 3)
    return c, lambda *p: -chest_core(*p)


def pelvis_cage():
    """Rows run from under the ribs into the edge around each leg and meet in the middle. A strip closes them between the legs."""
    c, rows, inside = Cage(), 7, HIP + np.array([-HIP[0], 0, 120])
    left, right = (c.shell(onto(hips, HIP_EDGE) * (s, 1, 1), hips, inside) for s in (1, -1))
    grid = np.zeros((rows + 1, 32), int)
    grid[0] = c.shell(waistline(), trunk, inside, turn=None)
    grid[rows, 1:16], grid[rows, :16:-1] = left[:15], right[:15]
    front, back = (cast(hips, (0, HIP[1], c.p[left[i], 2].mean()), [[0, y, 0]]) for i, y in ((0, -1), (14, 1)))
    grid[rows, 0], grid[rows, 16] = c.add(front)[0], c.add(back)[0]
    ends, top = c.p[grid[rows]], c.p[grid[0]]
    where = lambda p: np.unwrap(np.arctan2(p[:, 0], -(p[:, 1] - trunk.axis(p[:, 2])[:, 1])))
    A, B = where(top), where(ends)
    for r in range(1, rows):
        t = r / rows
        z = top[:, 2] + (ends[:, 2] - top[:, 2]) * t
        grid[r] = c.add(cast(hips, trunk.axis(z), flat(np.degrees(A + (B - A) * t))))
    c.patch(np.c_[grid, grid[:, :1]])
    strip = [0, *range(len(left) - 1, 13, -1)]
    middle = c.add(onto(hips, c.p[left[strip[1:-1]]] * (0, 1, 1)))
    c.patch(np.array([left[strip], [grid[rows, 0], *middle, grid[rows, 16]], right[strip]]))
    c.relax([*grid[1:-1].ravel(), *grid[-1, [0, 16]], *middle], hips)
    return c, hips


def hip_socket_cage():
    """Seen from inside, so it faces the balls."""
    c, loop = Cage(), onto(hips, HIP_EDGE)
    n, w = edge(loop, hips, (0, HIP[1], HIP[2] + 120))
    rim = loop + w * 3 - n * (SHELL + 2)
    for s in (1, -1):
        c.dome(hip_socket, (HIP + np.array([0, 0, 10])) * (s, 1, 1), c.tube([rim * (s, 1, 1)]), (-.5 * s, .15, .85), 3, 2)
    return c, lambda *p: -hip_socket(*p)


def hip_core_cage():
    """It starts on the inside of the thigh, just behind the edge, so nothing of it is hidden and none of the hollow shell
    shows. A black ring lies in the seat around the pin."""
    c, loop = Cage(), onto(thigh, THIGH_EDGE)
    n, w = edge(loop, thigh, HIP - 200 * UP)
    c.dome(hip_core, np.array([HIP_MIDDLE, *HIP[1:]]), c.tube([loop + w * (LIP + 3) - n * (SHELL - 1)]), (-.45, .4, .8), 3, 2)
    c.tube([circle(*hip_brass(), r, .3 - SEAT_DEEP, around(8)) for r in (HIP_BRASS - 1, HIP_BRASS + SEAT_GAP + .5)])
    return c, hip_core


def hip_brass():
    """Where the brass sits on the outside of the thigh, over the hip's axis, and which way it faces."""
    at = cast(thigh, HIP, [(1, 0, 0)])
    return at[0], unit(slope(thigh, at))[0]


def brass_cage(at, axis, radius, profile, c=None, sides=8):
    """A turned piece of brass that stands in its seat."""
    c, (*rings, middle) = c or Cage(), profile
    rim = c.tube([circle(at, axis, radius * out, -SEAT_DEEP if up is None else radius * up, around(sides)) for out, up in rings])
    c.cap(rim, lambda p: p + np.outer(radius * middle - (p - at) @ axis, axis), 1)
    return c, lambda x, y, z: np.linalg.norm(np.stack([x, y, z], -1) - at + axis * radius, axis=-1) - radius * 1.5


def hip_pin_cage():
    return brass_cage(*hip_brass(), HIP_BRASS, PIN)


def flank(p):
    """The chest's side beside some points."""
    return cast(chest, p * (0, 1, 1), np.tile([1., 0, 0], (len(p), 1)))


def hemline(): return level(chest, ribs.axis, around(28), lambda *p: above(chest_hem, *p), Z(350), Z(300))


ARCH = Curve(np.arange(-360, 721, 45), [66, 66, 62.5, 66, 66, 64, 62, 64] * 3 + [66], 18, 1)  # its radius: 0 in front, 90 on top


def arch():
    """The chest's opening for the arm, round about the shoulder's axis."""
    a = around(16, -45)
    r, a = ARCH(a), np.radians(a)
    return flank(np.stack([0*a, SHOULDER[1] - r * np.cos(a), SHOULDER[2] + r * np.sin(a)], 1))


def chest_cage():
    """A tube from the hem to the collar with a round opening let into each side for the arm."""
    c, a, rows, low, high = Cage(), around(28), 11, 4, 8
    collar = level(lambda *p: nape(*p) - 1.5, nape.axis, a, above_of(collar_seam, 0), Z(226), Z(180))
    hem = c.shell(hemline(), chest, (0, 0, 2000), turn=None)
    neck = c.shell(onto(chest, collar), chest, 2 * collar - collar.mean(0), turn=None)
    # The openings' edges sit in the grid: up the front, back over the top, down behind and forward below.
    square = [(low + i, 5) for i in range(4)] + [(high, 5 + i) for i in range(4)] + [(high - i, 9) for i in range(4)] + [(low, 9 - i) for i in range(4)]
    P, ids = np.zeros((rows + 1, 28, 3)), np.full((rows + 1, 28), -1)
    ids[0], ids[rows] = hem, neck
    for s in (1, -1):
        loop = arch()
        for (r, j), i in zip(square, c.shell(loop * (s, 1, 1), chest, (2 * loop - loop.mean(0)) * (s, 1, 1))):
            ids[r, j if s > 0 else 28 - j] = i
    pinned, hole = ids >= 0, np.zeros(ids.shape, bool)
    P[pinned] = c.p[ids[pinned]]
    hem, collar = P[0], P[rows]
    hole[low + 1:high, 6:9] = hole[low + 1:high, 20:23] = True
    for j in range(28):
        front, back = min(j, 28 - j), abs(j - 14)
        for r in range(1, rows):
            if pinned[r, j] or hole[r, j]:
                continue
            i = np.clip(r, low, high)
            if front < 5 or back < 5:
                p, q, t = (P[i, 5], P[i, 23], (5 + (j if j < 14 else j - 28)) / 10) if front < 5 else (P[i, 9], P[i, 19], (j - 9) / 10)
                share = (min(front, back) / 5)**2
                p, q = (q, p) if front < 5 else (p, q)
                key = p + (q - p) * t
            else:
                key, share = P[i, j], 1
            key = hem[j] + (key - hem[j]) * r / low if r < low else key + (collar[j] - key) * (r - high) / (rows - high) if r > high else key
            P[r, j] = (hem[j] + (collar[j] - hem[j]) * r / rows) * (1 - share) + key * share
    free, heart = ~pinned & ~hole, np.array([0, Y(1144), Z(244)])
    ids[free] = c.add(cast(chest, heart, P[free] - heart))
    ring = np.c_[ids, ids[:, :1]]
    for r, j in np.ndindex(rows, 28):
        q = ring[r, j], ring[r, j + 1], ring[r + 1, j + 1], ring[r + 1, j]
        if min(q) >= 0 and not (low <= r < high and (5 <= j < 9 or 19 <= j < 23)):
            c.q.append(q)
    c.relax(ids[free], chest)
    return c, chest


def shoulder_socket_cage():
    """Seen from inside."""
    c, loop = Cage(), arch()
    for s in (1, -1):
        side = np.array([s, 1, 1])
        c.core(lambda x, y, z: shoulder_socket(s * x, y, z), np.array([128, *SHOULDER[1:]]) * side, loop * side, chest, (2 * loop - loop.mean(0)) * side, (-s, 0, 0), 2, 2)
    return c, lambda x, y, z: -shoulder_socket(np.abs(x), y, z)


def sleeve_edges():
    """Where the neck's porcelain ends, above the collar and below the jaw."""
    a = around(16)
    return (level(nape, nape.axis, a, above_of(collar_seam, -10), Z(230), Z(170)), level(nape, nape.axis, a, above_of(jaw_seam, 20), Z(205), Z(150)))


def neck_cage():
    c, (low, top) = Cage(), sleeve_edges()
    first, last = c.shell(low, nape, top.mean(0)), c.shell(top, nape, low.mean(0))
    c.bridge(c.tube(between(nape, nape.axis, around(16), c.p[first], c.p[last], (.25, .5, .75)), first), last)
    return c, nape


def neck_core_cage():
    """The black inside of the neck, from under the collar up into the head."""
    c, a = Cage(), around(16)
    def ring(off, seam, up): return level(lambda *p: nape(*p) + off, nape.axis, a, above_of(seam, -up), Z(240), Z(140))
    rim = c.tube([ring(-5, collar_seam, -16), ring(4.5, collar_seam, -7), ring(4.5, collar_seam, 14), ring(4.5, jaw_seam, -24), ring(4.5, jaw_seam, -8)])
    c.dome(neck_core, np.array(NECK_BALL), rim, UP, 2, 2)
    return c, neck_core


def jawline():
    """The lower edge of the head and the point its columns turn around."""
    a, centre = around(24), np.array([0, Y(1134), Z(133)])
    lo, hi = np.full(24, -89.), np.full(24, 10.)
    for _ in range(26):
        e = np.radians((lo + hi) / 2)[:, None]
        rim = cast(skull, centre, flat(a) * np.cos(e) + UP * np.sin(e))
        past = above(jaw_seam, *rim.T) > .5
        lo, hi = np.where(past, lo, np.degrees(e[:, 0])), np.where(past, np.degrees(e[:, 0]), hi)
    return rim, centre


def under(p, up=.6):
    """Points on the underside of the jaw."""
    return np.c_[p[:, :2], jaw_seam(p[:, 0], p[:, 1]) + up]


def head_core_cage():
    """The black inside of the head, seen from below."""
    c, (rim, centre) = Cage(), jawline()
    inwards = unit((nape.axis(rim[:, 2]) - rim) * (1, 1, 0))
    c.cap(c.tube([under(rim + inwards * (SHELL - .5), 5)]), lambda p: under(p, 5), 3)
    return c, lambda x, y, z: jaw_seam(x, y) - z


def head_cage():
    c, (rim, centre) = Cage(), jawline()
    n, w = edge(rim, skull, (0, 0, 2000))
    inwards = unit((nape.axis(rim[:, 2]) - rim) * (1, 1, 0))
    # Two soft loops round the edge of the jaw. Its underside is as thick as the shell and turns up into the head.
    near = 2.5
    ring = c.tube([under(rim + inwards * SHELL) + UP * 9, under(rim + inwards * SHELL) + UP * 1.5, under(rim + inwards * (SHELL - 1.5)), under(rim + inwards * near), onto(skull, rim + w * near)])
    first = len(c.p)
    c.dome(head, centre, ring, UP, 5, 3)
    c.relax(np.arange(first, len(c.p)), head)
    return c, head


# --- The limbs ---------------------------------------------------------------------------------------------------------
# The left ones. The right ones are their reflections.

def sweep(solid, middle, first, second, degrees):
    """A ring in the plane of two directions."""
    a = np.radians(degrees)[:, None]
    return cast(solid, np.array(middle, float), np.cos(a) * np.array(first, float) + np.sin(a) * np.array(second, float))


def arm_edge():
    """The upper arm's edge around the black ball: 0 in front, 90 on top, 180 behind, 270 against the ribs."""
    a = around(16)
    across = Curve(np.arange(-360, 721, 45), [2, 5, 7, 5, 2, 0, -1, 0] * 3 + [2], 18, 1)(a)
    r = Curve(np.arange(-360, 721, 45), [53, 53, 53, 53, 53, 46, 42, 46] * 3 + [53], 18, 1)(a)
    a = np.radians(a)
    return onto(upper_arm, np.stack([SHOULDER[0] + across, SHOULDER[1] - r * np.cos(a), SHOULDER[2] + r * np.sin(a)], 1))


def upper_arm_cage():
    """The loops start around the shoulder's axis and turn down into the arm."""
    c, a, loops = Cage(), around(16), []
    start, end = np.array([152, *SHOULDER[1:]]), arm.axis(np.array(Z(290.)))
    first, low = c.shell(arm_edge(), upper_arm, (240, SHOULDER[1], SHOULDER[2])), c.shell(onto(upper_arm, ELBOW_HEM), upper_arm, SHOULDER)
    for s in (.2, .4, .6, .8, 1):
        t = np.radians(90 * s)
        loops.append(sweep(upper_arm, start + (end - start) * s, (0, -1, 0), (np.sin(t), 0, np.cos(t)), a))
    c.relax(ease(c, upper_arm, c.tube(loops, first), low, (.3, .58, .8, .93), arm.axis), upper_arm, 3)
    return c, upper_arm


def shoulder_core_cage():
    c = Cage()
    c.core(shoulder_core, (150, *SHOULDER[1:]), arm_edge(), upper_arm, (240, SHOULDER[1], SHOULDER[2]), (-1, 0, 0), 2, 2)
    return c, shoulder_core


def forearm_end(): return level(forearm, arm.axis, around(16), above_of(wrist_seam, -3), Z(484), Z(462))


def forearm_cage():
    c = Cage()
    low, top = c.shell(forearm_end(), forearm, ELBOW), c.shell(onto(forearm, FOREARM_HEM), forearm, WRIST)
    c.relax(ease(c, forearm, low, top, (.17, .34, .5, .64, .76, .86, .94), arm.axis), forearm, 3)
    return c, forearm


def elbow_core_cage():
    c = Cage()
    c.core(elbow_core, ELBOW, onto(upper_arm, ELBOW_HEM), upper_arm, SHOULDER, (0, -.1, -1), 3, 2)
    return c, elbow_core


def forearm_core_cage():
    c = Cage()
    c.core(forearm_core, ELBOW, onto(forearm, FOREARM_HEM), forearm, WRIST, (0, -.15, 1), 3, 2, deep=14)
    return c, forearm_core


def wrist_core_cage():
    c = Cage()
    c.core(wrist_core, WRIST, forearm_end(), forearm, ELBOW, -UP, 2, 2)
    return c, wrist_core


def elbow_cap_edge():
    """A saddle over the back of the elbow, along the brass at the sides."""
    middle = np.array(ELBOW)
    def spot(r, turn): return middle + r * np.array([0, np.cos(np.radians(turn)), np.sin(np.radians(turn))])  # 0 behind, 90 on top
    def far(turn, x): return cast(elbow_cap, middle, [spot(40, turn) - middle + (x, 0, 0)])[0]
    half = [far(38, 0), far(38.5, 13), far(41, 27), *(cast(elbow_cap, spot(29.5, t), [(1, 0, 0)])[0] for t in (44, 30, 15, 0, -15, -30, -44)), far(-41, 27), far(-38.5, 13), far(-38, 0)]
    return np.array(half + [2 * middle * (1, 0, 0) + p * (-1, 1, 1) for p in half[-2:0:-1]]), middle, spot(ELBOW_CAP, 0)


def elbow_cap_cage(): return plate(elbow_cap, ELBOW_CAP_THICK, *elbow_cap_edge())
def elbow_cap_back_cage(): return plate_back(elbow_cap, ELBOW_CAP_THICK, *elbow_cap_edge())
def elbow_disc_cage(): return disc_cage(ELBOW, 31.5, ELBOW_DISC, 12)


def above_of(seam, gap): return lambda *p: above(seam, *p) + gap


def ease(c, solid, low, top, steps, axis=leg.axis):
    """Loops between two edges, each leading into the next."""
    A, B = (np.unwrap(np.arctan2(*(p - axis(p[:, 2]))[:, :2].T * np.array([[1], [-1]]))) for p in (c.p[low], c.p[top]))
    B = B + 2 * np.pi * np.round((A - B).mean() / (2 * np.pi))
    low_z, top_z, start = c.p[low][:, 2], c.p[top][:, 2], len(c.p)
    c.bridge(c.tube([cast(solid, axis(z), flat(np.degrees(A + (B - A) * t))) for t, z in ((t, low_z + (top_z - low_z) * t) for t in steps)], low), top)
    return np.arange(start, len(c.p))


def thigh_cage():
    c = Cage()
    low = c.shell(onto(thigh, KNEE_HEM), thigh, HIP)
    rim = c.shell(onto(thigh, THIGH_EDGE), thigh, KNEE)
    c.relax(ease(c, thigh, low, rim, (.05, .12, .21, .33, .46, .59, .72, .84, .94)), thigh, 4)
    c.seat(thigh, *hip_brass(), HIP_BRASS)
    return c, thigh


def knee_core_cage():
    """The black hinge. It hangs from the inside of the thigh."""
    c, loop = Cage(), onto(thigh, KNEE_HEM)
    n, w = edge(loop, thigh, HIP)
    c.dome(knee_core, np.array(KNEE), c.tube([loop + w * (LIP + 3) - n * (SHELL - 1)]), (0, .1, -1), 4, 2)
    return c, knee_core


def shin_end(): return level(leg, leg.axis, around(16), above_of(ANKLE_SEAM, -4), Z(845), Z(812))


def ankle_core_cage():
    c = Cage()
    c.core(ankle_core, ANKLE, shin_end(), leg, KNEE, -UP, 2, 2)
    return c, ankle_core


def shin_cage():
    c = Cage()
    first, rim = c.shell(shin_end(), leg, KNEE), c.shell(onto(shin, SHIN_HEM), shin, ANKLE)
    c.relax(ease(c, shin, first, rim, (.17, .34, .5, .64, .76, .86, .94)), shin, 3)
    return c, shin


def shin_core_cage():
    """The black inside of the shin, which turns around the hinge."""
    c, loop = Cage(), onto(shin, SHIN_HEM)
    n, w = edge(loop, shin, ANKLE)
    c.dome(shin_core, np.array(KNEE), c.tube([loop + w * (LIP + 3) - n * (SHELL - 1), loop + w * (LIP + 4) - n * 18]), (0, .15, 1), 4, 2)
    return c, shin_core


def kneecap_edge():
    """A shield, seen from the front: level at the top, along the brass at the sides and low in the middle."""
    middle = np.array(KNEE)
    def radial(x, f, u): return cast(kneecap, middle, [(x, -f, u)])[0]
    half = [radial(0, 56, 31.5), radial(15, 57, 29), radial(28, 52, 23),
            *(cast(kneecap, middle + (0, -f, u), [(1, 0, 0)])[0] for f, u in ((40, 17), (39, 12), (38.5, 7), (38, 3), (38, -1), (38, -5), (39.5, -11))),
            radial(31, 45, -25), radial(17, 45, -43), radial(0, 42, -53)]
    return np.array(half + [2 * middle * (1, 0, 0) + p * (-1, 1, 1) for p in half[-2:0:-1]]), middle, middle + (0, -KNEECAP, -14)


def plate(solid, thick, loop, middle, inside):
    c = Cage()
    c.cap(c.shell(loop, solid, inside, thick), lambda p: cast(solid, middle, p - middle), 3)
    return c, solid


def plate_back(solid, thick, loop, middle, inside):
    """The black inside of a plate, which shows past its edge as the joint bends. It faces the hinge."""
    c = Cage()
    def back(*p): return solid(*p) + thick + .4
    n, w = edge(loop, solid, inside)
    c.cap(c.tube([onto(back, loop + w * 3 - n * thick)]), lambda p: cast(back, middle, p - middle), 3)
    return c, lambda *p: -back(*p)


def disc_cage(hinge, out, radius, sides):
    """The brass on both sides of a hinge, in one piece with it."""
    c = Cage()
    for s in (1, -1):
        brass_cage(np.array(hinge) + (s * out, 0, 0), np.array([s, 0, 0]), radius, DISC, c, sides)
    return c, lambda x, y, z: np.abs(x - hinge[0]) - out


def kneecap_cage(): return plate(kneecap, KNEECAP_THICK, *kneecap_edge())
def kneecap_back_cage(): return plate_back(kneecap, KNEECAP_THICK, *kneecap_edge())
def knee_disc_cage(): return disc_cage(KNEE, 40, KNEE_DISC, 12)


def foot_cage():
    """The loops run down from the ankle, turn around the heel and go on to the toes."""
    c, a = Cage(), around(16)
    axis = lambda z: np.stack([np.full(np.shape(z), ANKLE[0]), np.full(np.shape(z), ANKLE[1]), z], -1)
    top = level(sole, axis, a, lambda *p: above(ANKLE_SEAM, *p) + 4.5 + 4 * sstep((ANKLE[1] - p[1]) / 30), Z(850), Z(812))
    loops = []
    for i, (y0, z0, y1, z1) in enumerate(((1129.8, 830.4, 1168.5, 848), (1127.2, 835.6, 1172, 864), (1122.8, 839.6, 1170, 877), (1118.4, 843.6, 1156, 880.3),
                                          (1114, 847.6, 1136, 878), (1110, 851.3, 1115, 878.5))):  # columns and rows of the side view
        x = ANKLE[0] + (FOOT_MIDDLE((y0 + y1) / 2) * K - ANKLE[0]) * (i + 1) / 6
        loops.append(sweep(sole, (x, Y((y0 + y1) / 2), Z((z0 + z1) / 2)), unit(np.array([0, Y(y0) - Y(y1), Z(z0) - Z(z1)])), (1, 0, 0), a))
    for y in (1101, 1091, 1082, 1075):
        h = float(Z(FOOT_TOP(y))) * .48
        loops.append(sweep(sole, (FOOT_MIDDLE(y) * K, Y(y), h), (0, 0, h), (FOOT_WIDTH(y) * K, 0, 0), a))
    last = c.tube(loops, c.shell(top, sole, (*ANKLE[:2], 0), turn=None))
    toe = np.array([FOOT_MIDDLE(1090) * K, Y(1090), 14.])
    c.cap(last, lambda p: cast(sole, toe, p - toe), 2)
    return c, sole


# --- The hand ----------------------------------------------------------------------------------------------------------

def bone(M, x, r, degrees, solid):
    """A ring around a bone: 0 on the back, 90 on the thumb's side."""
    a = np.radians(degrees)
    d = np.cos(a)[:, None] * M[:3, 2] + np.sin(a)[:, None] * M[:3, 1]
    return cast(solid, M[:3, 3] + np.multiply.outer(x, M[:3, 0]), d, r)


def slant(L, cut):
    """Where along a bone its crisp end sits: at L on the back and `cut` short of it on the pad, or the other way round
    below zero. The next piece bends into that space."""
    return L - np.abs(cut) * (1 - np.sign(cut) * np.cos(np.radians(around(8)))) / 2


def sleeve(c, ring, M, x, radius):
    """The inside of a phalanx's end, which fits over the next one's ball."""
    a = np.radians(around(8))
    def place(x): return np.stack([x, np.sin(a) * (radius + GAP), np.cos(a) * (radius + GAP)], 1) @ M[:3, :3].T + M[:3, 3]
    c.tube([place(x), place(x - 10)], ring, True)


def palm_cage():
    c, eight = Cage(), around(8)
    order = {"P": 0, "R": 2, "M": 4, "I": 6}  # the first of the three columns that each finger grows from
    core = lambda *p: palm(*p, thumb=False)
    base = {k: bone(BUILT[k + "1"], 16 if k == "P" else 19, 25, eight, lambda *p, k=k: first_phalanx(k, *local(BUILT[k + "1"], *p))) for k in order}
    top, low, mid = np.zeros((9, 3)), np.zeros((9, 3)), np.zeros((9, 3))
    for k, i in order.items():
        top[i:i+3] += base[k][[7, 0, 1]]
        low[i:i+3] += base[k][[5, 4, 3]]
        mid[[i, i+2]] += base[k][[6, 2]]
    for i in (2, 4, 6):  # a web between two fingers
        at = (mid[i] / 2) * (0, 1, 1) + (min(BUILT[k + "1"][0, 3] for k in order if i in (order[k], order[k] + 2)) - 4, 0, 0)
        top[i], mid[i], low[i] = cast(core, at, np.array([[1, 0, .85], [1, 0, 0], [1, 0, -.85]]))
    a = np.radians(around(20, -72))
    wrist = np.stack([np.full(20, 3.), np.sin(a) * 22, np.cos(a) * 20], 1)
    start = np.concatenate([top, mid[8:], low[::-1], mid[:1]])
    rings = []
    for back in (9, 18, 28, 39, 58, 78, 96):
        t = back / 113
        p = start + (wrist - start) * t
        heart = np.concatenate([(p[:9] + p[10:19][::-1]) / 2, p[9:10] - (0, 14, 0), ((p[:9] + p[10:19][::-1]) / 2)[::-1], p[19:] + (0, 14, 0)])
        heart[[0, 18]] += (0, 8, 0)
        heart[[8, 10]] -= (0, 8, 0)
        rings.append(cast(core, heart, p - heart, 60))
    # The last ring takes the forearm's outline, across a dark gap from it.
    R = np.diag([-1, 1, 1]) @ hanging_wrist()[:3, :3]  # from the right hand to the left forearm
    d = wrist @ R.T
    rim = level(forearm, arm.axis, np.degrees(np.arctan2(d[:, 0], -d[:, 1])), above_of(wrist_seam, 3.5), Z(484), Z(462))
    rim = c.shell(onto(core, (rim - WRIST) @ R), core, (60, 0, 0), 4, None)

    T, B = c.add(top), c.add(low)
    M = np.full(9, -1)
    M[::2] = c.add(mid[::2])
    first = np.concatenate([T, M[8:], B[::-1], M[:1]])
    ids = [first, *(c.add(r) for r in rings), rim]
    thumb_rows = 4, 5
    lost = ids[thumb_rows[1]][10]  # the middle of the square the thumb grows from
    for r in range(len(ids) - 1):
        for i in range(20):
            if not (r in thumb_rows and i in (9, 10)):
                j = (i + 1) % 20
                c.q.append((ids[r][i], ids[r][j], ids[r + 1][j], ids[r + 1][i]))
    free = [i for i in np.concatenate([*ids[1:-1], T, B, M[M >= 0]]) if i != lost]
    for k, i in order.items():
        J, L = BUILT[k + "1"], PHALANX[k][0]
        loop = np.array([T[i+1], T[i+2], M[i+2], B[i+2], B[i+1], B[i], M[i], T[i]])
        end = J, slant(L, CUTS[0]), FIRST * SIZE[k]
        loops = [bone(J, x, 25, eight, palm) for x in ((23, 30) if k == "P" else (28, 37))]
        loops.append(bone(J, end[1], 25, eight, lambda *p, k=k: first_phalanx(k, *local(BUILT[k + "1"], *p))))
        sleeve(c, c.tube(loops, loop), *end)
    # The thumb grows from a square of the palm's side.
    r0, r1 = thumb_rows[0], thumb_rows[1] + 1
    middle_row = ids[r0 + 1]
    loop = np.array([ids[r0][9], ids[r0][10], ids[r0][11], middle_row[11], ids[r1][11], ids[r1][10], ids[r1][9], middle_row[9]])
    J, L = BUILT["T1"], PHALANX["T"][0]
    web = J[:3, :3].T @ (np.array([65, 24, -5.]) - J[:3, 3])
    inner = .5 + .5 * np.cos(np.radians(eight - np.degrees(np.arctan2(web[1], web[2]))))  # the loops fan around the web
    ring = [bone(J, 36 + 9 * inner, 25, eight, lambda *p: np.maximum(palm(*p), thumb_base(*local(J, *p)) - 2.6)), bone(J, slant(L, CUTS[2]), 25, eight, lambda *p: thumb_base(*local(J, *p)))]
    turns = [(np.linalg.norm(c.p[loop] - ring[0][(d * np.arange(8) + s) % 8], axis=1).sum(), d, s) for d in (1, -1) for s in range(8)]
    _, d, s = min(turns)
    turn = (d * np.arange(8) + s) % 8
    root = len(c.p) + np.arange(8)
    end = c.tube([r[turn] for r in ring], loop)
    sleeve(c, end[np.argsort(turn)], J, slant(L, CUTS[2]), THUMB)
    c.relax([*free, *root], palm, 25)
    for i in (2, 4, 6):  # the webs, a little deeper than the solid's fillets, so that they stay behind the first loops
        c.p[[T[i], M[i], B[i]]] -= 3, 0, 0
    c.relax([*loop[:3], *ids[r0 - 1][9:12]], rounds=4)  # the web, softer than the solid's
    c.p, c.q = np.delete(c.p, lost, 0), [[i - (i > lost) for i in q] for q in c.q]
    c.crisp = [[i - (i > lost) for i in e] for e in c.crisp]
    return c, palm


def middle_cage(k):
    c, a, solid, L = Cage(), around(8), middle_phalanx(k), PHALANX[k][1]
    first = c.tube([bone(np.eye(4), 0, 25, a, solid)])
    end = slant(L, CUTS[1])
    sleeve(c, c.tube([bone(np.eye(4), x, 25, a, solid) for x in (L * .33, L * .66, end)], first), np.eye(4), end, SECOND * SIZE[k])
    c.dome(solid, np.zeros(3), first, (-1, 0, 0), 1, 1)
    return c, solid


def tip_cage(k):
    c, a, solid, L = Cage(), around(8), last_phalanx(k), PHALANX[k][2]
    first = c.tube([bone(np.eye(4), 0, 25, a, solid)])
    last = c.tube([bone(np.eye(4), x, 25, a, solid) for x in (L * .28, L * .56)], first)
    c.dome(solid, np.array([L * .56, 0, 0]), last, (1, 0, 0), 2, 1)
    c.dome(solid, np.zeros(3), first, (-1, 0, 0), 1, 1)
    return c, solid


def thumb_cage():
    c, a, L1, L = Cage(), around(8), *PHALANX["T"][1:]
    first = c.tube([bone(np.eye(4), 0, 25, a, thumb)])
    last = c.tube([*(bone(np.eye(4), x, 25, a, thumb) for x in (11, 22, L1 - 7)), *(bone(TIP, x, 25, a, thumb) for x in (0, 7, L * .55))], first)
    c.dome(thumb, TIP[:3, 3] + TIP[:3, 0] * L * .55, last, TIP[:3, 0], 2, 1)
    c.dome(thumb, np.zeros(3), first, (-1, 0, 0), 1, 1)
    return c, thumb


# --- The normal map ----------------------------------------------------------------------------------------------------
# What shows on the skin and not in the outline: flat planes, the nails and a small round on every seam of the hands. The map
# holds only the way each one turns the light. The cages stay as they are.

SIZE_OF_MAP = 2048


def bump(t): return np.exp(-t * t)


def climb(height, e=.04):
    """The uphill slope of a height over the skin."""
    return lambda p: np.stack([(height(p + d) - height(p - d)) / (2 * e) for d in np.eye(3) * e], 1)


def nail(x0, x1, w):
    """A long oval plate on the back of a fingertip inside a hairline groove."""
    c, a = (x0 + x1) / 2, (x1 - x0) / 2

    def height(x, y, z):
        u, v = np.abs(x - c) / a + 1e-6, np.abs(y) / w + 1e-6
        rho = (u**2.6 + v**2.6)**(1 / 2.6)
        d = (rho - 1) / np.sqrt((u**1.6 / a)**2 + (v**1.6 / w)**2) * rho**1.6
        return sstep(z / 2.2) * (.2 * (1 - sstep((d + .6) / .75)) - .34 * bump((d - .1) / .32))
    return height


def nail_of(k):
    s, L = SIZE[k], PHALANX[k][2]
    plate = nail(L * .42, L - 1.2, 3.7 * s)
    return lambda p: plate(*p.T)


def thumbnail(p):
    L = PHALANX["T"][2]
    return nail(L * .3, L - 1.3, 5.5)(*local(TIP, *p.T))


# --- Carving -----------------------------------------------------------------------------------------------------------
# Each piece was cut to shape with a knife and never sanded. Long cuts run along the body, shorter ones take off the corners
# they left, and small shavings gather near the rims. Every cut is a flat that follows the skin and leaves it again, and the
# deepest one shows. So edges fall where two flats meet, and a cut that ends comes to a point.

KNIFE = {"limb": ((.5, .98), 9, 20, 1.), "hand": ((.65, 1.05), 2, 3, .8), "body": ((.48, .9), 9, 14, 1.), "cap": ((.55, .95), 2, 4, 1.),
         "hips": ((.48, .9), 5, 0, 1.),  # shavings turn into dents where he rounds under
         "head": ((.8, 1.2), 0, 0, .4)}  # broad and faint, because narrow edges on a skull look like veins
# how far round a long cut reaches, how many shorter cuts and shavings there are, and how much of the roundness they take away
CARVED_AS = {"Chest": "body", "Pelvis": "hips", "Head": "head", "Foot": "body", "Kneecap": "cap", "ElbowCap": "cap"}


class Carved:
    """One piece as the knife left it, from points on its smooth skin and the way they face."""

    def __init__(self, P, N, wide, medium, small, soft, under=.72):
        luck, self.soft, self.under = np.random.default_rng(len(P)), soft, under
        self.middle = P.mean(0)
        self.way, *self.cross = np.linalg.svd(P - self.middle, full_matrices=False)[2]
        v = (P - self.middle) @ self.way
        low, high, rows, mids = v.min(), v.max(), [], []
        for row in np.linspace(low, high, 14):
            near = P[np.abs(v - row) < (high - low) / 14] - self.middle
            if len(near) > 6:
                across = near @ np.transpose(self.cross)
                rows.append(row)
                mids.append((across.min(0) + across.max(0)) / 2)
        self.line, self.long, self.half = np.polyfit(rows, mids, 2), high - low, (low + high) / 2
        a, v = self.chart(P, N)
        self.round = np.median(np.linalg.norm((P - self.middle) @ np.transpose(self.cross) - self.centre(v), axis=1))
        # Each cut: how far round and along it lies, half its length, how deep it goes and how much it winds.
        widths = luck.uniform(*wide, 40)
        widths = widths[:np.searchsorted(widths.cumsum(), 2 * np.pi) + 1]
        widths *= 2 * np.pi / widths.sum()
        cuts = [(x, self.half, np.inf, luck.uniform(.03, .06), luck.uniform(-.25, .25)) for x in widths.cumsum() - widths / 2 + luck.uniform(0, 7)]
        cuts += [(luck.uniform(0, 7), luck.uniform(low, high), self.long * luck.uniform(.16, .36), luck.uniform(.052, .07), luck.uniform(-.25, .25)) for _ in range(medium)]
        for _ in range(small):
            end = luck.uniform(.02, .16) if luck.random() < .6 else luck.uniform(0, .5)
            end = end if luck.random() < .5 else 1 - end
            cuts.append((luck.uniform(0, 7), low + end * self.long, min(self.round * luck.uniform(.5, 1.1), self.long * .22), luck.uniform(.046, .062), luck.uniform(-.3, .3)))
        self.cuts, self.rows, self.paths = cuts, np.linspace(low, high, 25), []
        for at, _, _, _, wind in cuts:
            q = (wrapped(a[:, None] - self.angle(at, wind, self.rows)) / .1)**2 + ((v[:, None] - self.rows) / (self.long / 24))**2
            w = np.exp(-q) + 1e-4 * np.exp(-q / 16) + 1e-12
            w /= w.sum(0)
            self.paths.append((w.T @ P, unit(w.T @ N)))

    def centre(self, v): return v[:, None]**2 * self.line[0] + v[:, None] * self.line[1] + self.line[2]

    def angle(self, at, wind, v): return at + wind * (v - self.half) / self.long

    def chart(self, p, n):
        """Points on the unrolled piece: how far round, half by place and half by facing, and how far along."""
        d, lean = p - self.middle, n @ self.way
        v = d @ self.way
        across, facing = d @ np.transpose(self.cross) - self.centre(v), n @ np.transpose(self.cross)
        a = np.arctan2(across[:, 1], across[:, 0])
        return a + .5 * np.sqrt(np.maximum(1 - lean**2, 0)) * wrapped(np.arctan2(facing[:, 1], facing[:, 0]) - a), v

    def __call__(self, p, n):
        """The way the deepest cut over each point faces, rounding over a little where two meet."""
        (a, v), deepest, over = self.chart(p, n), np.full(len(p), -1e9), []
        step = np.clip((v - self.rows[0]) / (self.rows[1] - self.rows[0]), 0, len(self.rows) - 1.001)
        row, part = step.astype(int), (step % 1)[:, None]
        for (at, along, reach, deep, wind), (spots, faces) in zip(self.cuts, self.paths):
            t = (v - along) / reach
            i = np.flatnonzero((np.abs(wrapped(a - self.angle(at, wind, v))) < 1.6) & (np.abs(t) < 1.5))
            j, f = row[i], part[i]
            spot, face = spots[j] * (1 - f) + spots[j + 1] * f, unit(faces[j] * (1 - f) + faces[j + 1] * f)
            cut = ((p[i] - spot) * face).sum(1) + self.round * (deep - .055 * t[i]**2)
            cut -= self.round * 2 * np.clip((.84 - (face * n[i]).sum(1)) / .1, 0, 1)  # too steep to be a cut into this side
            deepest[i] = np.maximum(deepest[i], cut)
            over.append((i, cut, face))
        out = n * 1e-9
        for i, cut, face in over:
            near = cut > deepest[i] - self.soft * 5
            out[i[near]] += np.exp((cut[near] - deepest[i[near]]) / self.soft)[:, None] * face[near]
        out = unit(out)
        # The cuts run together where a piece rounds over its end, and there they fade into the skin instead of smudging.
        true = np.clip(((out * n).sum(1) - .77) / .12, 0, 1) * np.clip((self.under - np.abs(n @ self.way)) / .3, 0, 1)
        return unit(n + (out - n) * true[:, None])


def wrapped(a): return (a + np.pi) % (2 * np.pi) - np.pi


# --- Gold --------------------------------------------------------------------------------------------------------------
# Kintsugi: he broke and was put back together. Porcelain breaks in long smooth lines. One runs from edge to edge, and another
# stops where it meets it, close to square on. The line of gold is thin, even and a little rounded. It webs out where breaks meet
# and widens at a rim. The few pieces that were lost are filled level and gilded. The sides sit almost straight. All of that is in
# the normals. A second map keeps the distance to the gold in red, which stays sharp up close, and in green where the gold is
# rubbed off, down to the black lacquer under it.

GOLD_WIDE, GOLD_REACH = 1.5, 4.  # half its usual width, and how far the map measures, in millimetres
BEAD = .75  # how far a filled piece rises, and a line a tenth less


def crack(solid, spots, seed, rims=(True, True), lost=(), rubbed=()):
    """A break through some points on a solid: its line and the outward normal along it. It runs on over an edge at a rim,
    stops against another break where `rims` is False and thins out to nothing where it is None. `lost` says what is missing: a "corner" where it starts at another break, a "chip" at the rim it starts or ends at, or a "piece"
    some share along it. `rubbed` has the share along it and the half length of every worn stretch."""
    luck, p = np.random.default_rng(seed), np.array(spots, float)
    for end, rim in zip((0, -1), rims):
        if rim:
            way = unit(p[end] - p[1 if end == 0 else -2])
            p = np.concatenate([[p[0] + way * 5], p]) if end == 0 else np.concatenate([p, [p[-1] + way * 5]])
    h = np.linalg.norm(np.diff(p, axis=0), axis=1)[:, None]
    d = np.diff(p, axis=0) / h
    m = np.concatenate([d[:1], .5 * (d[:-1] * h[1:] + d[1:] * h[:-1]) / (h[1:] + h[:-1]), d[-1:]])  # nearly straight between its points
    line = [p[:1]]
    for k in range(len(h)):
        t = np.linspace(0, 1, max(int(np.ceil(h[k, 0] / 7)), 1) + 1)[1:, None]
        line.append((2*t**3 - 3*t**2 + 1) * p[k] + (t**3 - 2*t**2 + t) * h[k] * m[k] + (-2*t**3 + 3*t**2) * p[k+1] + (t**3 - t**2) * h[k] * m[k+1])
    line = onto(solid, np.concatenate(line))
    at = np.r_[0, np.linalg.norm(np.diff(line, axis=0), axis=1).cumsum()]
    waver = sum(size * np.sin(2 * np.pi * at / luck.uniform(*wave) + luck.uniform(0, 6.3)) for size, wave in ((.7, (60, 100)), (.35, (22, 38))))
    side = unit(np.cross(unit(slope(solid, line)), np.gradient(line, axis=0)))
    line = onto(solid, line + side * (waver * np.clip(np.minimum(at, at[-1] - at) / 15, 0, 1))[:, None])
    return line, unit(slope(solid, line)), seed, rims, lost, rubbed


def off(main, spot, to):
    """Where another break stops against this one near some spot, coming from a point almost square on."""
    k = np.clip(np.linalg.norm(main[0] - spot, axis=1).argmin(), 1, len(main[0]) - 2)
    start, along = main[0][k], unit(main[0][k + 1] - main[0][k - 1])
    way = to - start
    return [start, start + unit(unit(way) * .6 + unit(way - (way @ along) * along) * .4) * min(16, .3 * np.linalg.norm(way))]


def round_at(solid, axis, row, degrees):
    """A point on a solid by its row on the sheet and its side: 0 in front, 90 on his left."""
    return cast(solid, axis(np.array([float(Z(row))])), flat(np.array([float(degrees)])))[0]


def nearest(loop, at): return loop[np.linalg.norm(loop - at, axis=1).argmin()]


def chest_cracks():
    at = lambda row, degrees: round_at(chest, ribs.axis, row, degrees)
    left, hem = arch(), hemline()
    right = left * (-1, 1, 1)
    side = lambda loop, back, up: nearest(loop, np.array([loop[0, 0], SHOULDER[1] + back, SHOULDER[2] + up]))
    knot, low = at(262, 166), at(292, 172)
    main = crack(chest, [side(right, 58, 30), at(238, 210), knot, at(252, 146), side(left, 65, -10)], 3)
    return [main, crack(chest, [*off(main, knot, low), low, hem[12]], 8, (False, True), ["corner"]),
            crack(chest, [side(left, -64, 5), at(256, 34), at(282, 41), hem[2]], 13)], []


def pelvis_cracks():
    at = lambda row, degrees: round_at(hips, trunk.axis, row, degrees)
    top, leg_hole, first = waistline(), onto(hips, HIP_EDGE), at(356, 189)
    main = crack(hips, [top[17], first, at(396, 180), at(420, 160), nearest(leg_hole, np.array(HIP) + (45, 60, 65))], 21, lost=["chip start"])
    return [main, crack(hips, [*off(main, first, at(372, 222)), at(372, 222), at(384, 262), at(366, 296), top[27]], 24, (False, True))], []


def head_cracks():
    rim, centre = jawline()
    def at(degrees, up): return cast(head, centre, [flat(np.array([degrees]))[0] * np.cos(np.radians(up)) + UP * np.sin(np.radians(up))])[0]
    knot = at(259, 24)
    main = crack(head, [at(216, 38), at(240, 34), knot, at(280, 8), at(290, -6)], 31, (None, None))
    return [main, crack(head, [*off(main, knot, at(246, 7)), at(246, 7), rim[16]], 37, (False, True), ["corner"])], []


def thigh_cracks():
    at = lambda row, degrees: round_at(thigh, leg.axis, row, degrees)
    knee, end, (pin, _) = onto(thigh, KNEE_HEM), onto(thigh, THIGH_EDGE), hip_brass()
    knot, other = at(576, 66), at(572, 12)
    main = crack(thigh, [pin, at(488, 74), at(530, 56), knot, at(596, 52), knee[2]], 45, (False, True), [.42], [(.24, 34)])
    return ([crack(thigh, [knee[2], at(592, 38), other, at(590, 338), knee[17]], 41, lost=["chip start"])],
            [main, crack(thigh, [*off(main, knot, at(598, 100)), at(598, 100), knee[7]], 47, (False, True), ["corner"]), crack(thigh, [pin, end[9]], 48, (False, True))])


def upper_arm_cracks():
    at = lambda row, degrees: round_at(upper_arm, arm.axis, row, degrees)
    return [], [crack(upper_arm, [arm_edge()[7], at(258, 158), at(292, 118), at(322, 132), onto(upper_arm, ELBOW_HEM)[5]], 51, lost=["chip end"], rubbed=[(.5, 26)])]


def forearm_cracks():
    at = lambda row, degrees: round_at(forearm, arm.axis, row, degrees)
    elbow, end, knot = onto(forearm, FOREARM_HEM), forearm_end(), at(398, 98)
    main = crack(forearm, [elbow[3], at(384, 78), knot, at(428, 78), at(452, 40), end[1]], 63, rubbed=[(.62, 24)])
    return ([crack(forearm, [elbow[2], at(396, 40), at(424, 74), at(450, 96), end[5]], 61)],
            [main, crack(forearm, [*off(main, knot, at(408, 150)), at(408, 150), at(402, 192), elbow[10]], 64, (False, True), ["corner"])])


def shin_cracks():
    at = lambda row, degrees: round_at(shin, leg.axis, row, degrees)
    knee, end, knot, low = onto(shin, SHIN_HEM), shin_end(), at(706, 74), at(772, 42)
    return ([crack(shin, [end[4], at(796, 78), low, at(792, 8), end[15]], 71)],
            [crack(shin, [knee[2], at(682, 44), knot, at(716, 140), at(692, 205), knee[10]], 74, lost=["chip start"])])


CRACKS = {"Chest": chest_cracks, "Pelvis": pelvis_cracks, "Head": head_cracks, "Thigh": thigh_cracks, "UpperArm": upper_arm_cracks,
          "Forearm": forearm_cracks, "Shin": shin_cracks}


class Mend:
    """One break as it was mended: how wide its gold runs, what was lost along it and how its two sides sit."""

    def __init__(self, line, faces, seed, rims, lost, rubbed, size):
        luck, self.line, self.faces, self.deep = np.random.default_rng(seed + 1000), line, faces, 9 * size
        self.far, ways = np.linalg.norm(np.diff(line, axis=0), axis=1), unit(np.diff(line, axis=0))
        self.at = np.r_[0, self.far.cumsum()]
        left, whole = unit(np.cross(faces[:-1], ways)), self.at[-1]
        self.left = unit(np.concatenate([left[:1], left[:-1] + left[1:], left[-1:]]))
        steps = np.arange(0, whole + 70, 35.)
        self.wide, self.high = (Curve(steps, np.exp(luck.normal(0, uneven, len(steps))), 6) for uneven in (.1, .06))
        self.rims = [at for at, rim in zip((5, whole - 5), rims) if rim]  # the line runs 5 mm past the edge
        self.ends = [at for at, rim in zip((0, whole), rims) if rim is None]
        self.lean = np.tan(np.radians(luck.uniform(1, 2.5, 2) * luck.choice([-1, 1], 2)))  # each side, toward the left of the line
        self.rubbed = [(share * whole, long, luck.uniform(0, 6.3)) for share, long in rubbed]
        # Lost pieces lie flat against the line: along it, to its side, and their outline.
        self.lost, turn = [], luck.choice([-1, 1])
        for what in lost:
            if what == "corner":
                i, step, shape = 0, 1, [(1.2, -5), (1.2, 1.2), (3, .6), (10, .2), (9, -.5), (4, -2.8)]
            elif isinstance(what, str):
                i, step = (0, 1) if what.endswith("start") else (len(line) - 1, -1)
                shape = [(0, -6), (0, 3), (8, 2), (13, .3), (11.5, -1.5), (9, -4)]
            else:
                i, step = np.abs(self.at - what * whole).argmin(), 1
                shape = [(-13, 0), (-6, 1.7), (-.5, 4), (2.5, 4.4), (5, 3.1), (8.5, 0)]
            way = line[i + 2 * step] - line[i]
            way = unit(way - (way @ faces[i]) * faces[i])
            self.lost.append((line[i], way, np.cross(faces[i], way), faces[i], np.array(shape, float) * (1, turn) * size, 1.2))
        # Here and there the edges broke rough: they are chipped and worn down, and slivers came off at a slant.
        self.rough, self.seed = [], luck.uniform(0, 6.3, 4)
        count = max(round(whole / 190), 1)
        for k in range(count):
            middle, long = whole * (k + luck.uniform(.3, .7)) / count, luck.uniform(17, 30)
            if any(abs(middle - at) < reach for at, reach in [spot[:2] for spot in self.rubbed] + [(end, 45) for end in self.ends]):
                continue
            self.rough.append((middle, long))
            lean, first = luck.choice([-1, 1]), luck.choice([-1, 1])
            for side, along in ((first, -.45), (-first, .45)):
                i = np.clip(np.abs(self.at - middle - (along + luck.uniform(-.15, .15)) * long).argmin(), 1, len(line) - 2)
                way, high = unit(line[i + 1] - line[i - 1]) * lean, luck.uniform(2.2, 3.6)
                way = unit(way - (way @ faces[i]) * faces[i])
                sliver = [(-luck.uniform(8, 13), 0), (luck.uniform(0, 3), high * .75), (luck.uniform(7, 11), high), (luck.uniform(5, 7), 0)]
                self.lost.append((line[i], way, np.cross(faces[i], way), faces[i], np.array(sliver) * (1, side) * size, .2))

    def width(self, s):
        return GOLD_WIDE * self.wide(s) * (1 + sum(.5 * np.exp(-((s - at) / 6)**2) for at in self.rims)) * self.left_at(s)**.6

    def left_at(self, s):
        """How much of the break is left near an end that runs out to a hairline."""
        return np.prod([np.clip(np.abs(s - at) / 40, 0, 1) for at in self.ends] or [np.ones(np.shape(s))], axis=0)

    def nearest(self, p, reach):
        """How far some points are from the line, counted along the skin, on which part of it and which side."""
        best, part, share, side = np.full(len(p), 1e3), np.zeros(len(p), int), np.zeros(len(p)), np.zeros(len(p))
        for k, (a, b, n) in enumerate(zip(self.line[:-1], self.line[1:], self.faces)):
            i = np.flatnonzero((np.abs(p - (a + b) / 2) < np.abs(b - a) / 2 + reach).all(1))
            t = np.clip((p[i] - a) @ (b - a) / self.far[k]**2, 0, 1)
            r = p[i] - a - t[:, None] * (b - a)
            deep = r @ n
            flat_r = np.where(np.abs(deep) < self.deep, np.sqrt(np.maximum((r * r).sum(1) - deep**2, 0)), 1e3)
            nearer = flat_r < best[i]
            j = i[nearer]
            best[j], part[j], share[j] = flat_r[nearer], k, t[nearer]
            side[j] = (r[nearer] * (self.left[k] * (1 - t[nearer])[:, None] + self.left[k + 1] * t[nearer][:, None])).sum(1)
        return best, part, share, side


def outline(x, y, corners):
    """How far some points are from the edge of a flat shape, below zero inside it."""
    far, inside = np.full(len(x), 1e3), np.zeros(len(x), bool)
    for (ax, ay), (bx, by) in zip(corners, np.roll(corners, -1, 0)):
        t = np.clip(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax)**2 + (by - ay)**2), 0, 1)
        far = np.minimum(far, np.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)))
        if ay != by:
            inside ^= ((ay > y) != (by > y)) & (x < (bx - ax) * (y - ay) / (by - ay) + ax)
    return np.where(inside, -far, far)


def mended(p, mends):
    """At some points: the distance to the edge of the gold, below zero on it, how high it stands and how far it is rubbed off.
    The gold goes as deep as the porcelain is thick."""
    out, rounded, high, rub, worn = np.full(len(p), 9.), np.full(len(p), 1.2), np.ones(len(p)), np.zeros(len(p)), np.zeros(len(p))
    def jagged(x): return np.arcsin(np.sin(x)) * 2 / np.pi
    for m in mends:
        r, part, share, side = m.nearest(p, 18)
        i = np.flatnonzero(r < 18)
        s = m.at[part[i]] + share[i] * m.far[part[i]]
        edge, body = r[i] - m.width(s), np.full(len(i), 1.4)
        rough = np.max([np.clip(1.4 - 1.4 * ((s - at) / long)**2, 0, 1) for at, long in m.rough] or [np.zeros(len(i))], axis=0)
        a, b = np.where(side[i] > 0, m.seed[0], m.seed[1]), np.where(side[i] > 0, m.seed[2], m.seed[3])
        edge -= rough * (.45 * jagged(s / .95 + a) + .65 * jagged(s / 2.3 + b))
        worn[i] = np.maximum(worn[i], rough)
        for centre, way, left, face, corners, soft in m.lost:
            q = p[i] - centre
            piece = np.where(np.abs(q @ face) < m.deep, outline(q @ way, q @ left, corners) - soft, 9)
            body = np.where(piece < edge, 1.8, body)
            edge = smin(edge, piece, 3 if soft > 1 else 1)
        for at, long, phase in m.rubbed:
            grain = .5 + .22 * np.sin(s / 3.1 + phase) + .18 * np.sin(s / 1.9 + 2.6 * phase + side[i]) + .1 * np.sin(s / 1.1 - 1.7 * side[i])
            rub[i] = np.maximum(rub[i], np.clip((.8 * np.clip(1 - ((s - at) / long)**2, 0, 1) - grain) / .3, 0, 1))
        nearer = edge < out[i]
        rounded[i], high[i] = np.where(nearer, body, rounded[i]), np.where(nearer, m.high(s), high[i])
        out[i] = smin(out[i], edge, 7)
    level = np.sin(np.pi / 2 * np.clip(-out / rounded, 0, 1)) * BEAD * high * np.sqrt(rounded / 1.8)
    level -= .4 * worn * np.clip(1 - out / 1.3, 0, 1)**2
    return np.clip(out, -GOLD_REACH, GOLD_REACH), level, rub


def settled(p, mends):
    """How each side of a break leans from where it was, most at the break and fading away from it."""
    out = np.zeros((len(p), 3))
    for m in mends:
        r, part, share, side = m.nearest(p, 48)
        i = np.flatnonzero(r < 60)
        k, t = part[i], share[i][:, None]
        left = m.left[k] * (1 - t) + m.left[k + 1] * t
        past = np.where((k == 0) & (share[i] == 0), (m.line[0] - p[i]) @ unit(m.line[1] - m.line[0]),
                        np.where((k == len(m.far) - 1) & (share[i] == 1), (p[i] - m.line[-1]) @ unit(m.line[-1] - m.line[-2]), 0))
        across = np.clip(side[i] / 1.2, -1, 1) * .5 + .5
        fade = np.exp(-(r[i] / 26)**2 - (np.maximum(past, 0) / 3)**2) * m.left_at(m.at[k] + share[i] * m.far[k])
        out[i] += left * ((m.lean[0] * across + m.lean[1] * (1 - across)) * fade)[:, None]
    return out


TIPS = {f"{FINGERS[k].title()}Tip": k for k in FINGERS if k != "T"}
DETAIL = {"Thumb": climb(thumbnail), **{name: climb(nail_of(k)) for name, k in TIPS.items()}}
CLOSER = {"Thumb": 8, **{name: 9 for name in TIPS}}  # how much finer the side with the detail is


def on_hand(name): return any(name == piece[0] for piece in HAND)


def charts(name, p, q, crisp, solid):
    """Which flat piece of the map every quad belongs to, which skin it is part of, or -1 where it is hidden, and how fine
    the map is there. Creases part the skins, and the sides part the pieces. A shell's turned-in edge lies on its own, or it
    would tie the front to the back around every opening."""
    crisp = {tuple(sorted(map(int, e))) for e in crisp}
    c = p[q]
    n = unit(np.cross(c[:, 2] - c[:, 0], c[:, 3] - c[:, 1]))
    front = n @ TIP[:3, 2] > 0 if name == "Thumb" else n[:, 0] > 0 if name == "Foot" else n[:, 2] > 0 if on_hand(name) else n[:, 1] < 0
    far = np.abs(solid(*c.mean(1).T))
    side = front + 4 * (far > 2)
    if name == "Palm":  # the thumb's sleeve lies on its own, or it folds back onto the web beside it
        X, V, W = local(BUILT["T1"], *c.mean(1).T)
        side += 2 * ((X > 24) & (np.hypot(V, W) < 14))
    owners = {}
    for i, f in enumerate(q):
        for a, b in zip(f, np.roll(f, -1)):
            owners.setdefault((min(a, b), max(a, b)), []).append(i)

    def spread(joined):
        label = np.arange(len(q))
        links = np.array([o for e, o in owners.items() if len(o) == 2 and e not in crisp and joined(*o)])
        while True:
            low = label[links].min(1)
            new = label.copy()
            np.minimum.at(new, links[:, 0], low)
            np.minimum.at(new, links[:, 1], low)
            if (new == label).all():
                return label
            label = new
    whole = spread(lambda a, b: True)
    shows = np.isin(whole, [k for k in np.unique(whole) if np.median(far[whole == k]) < 1.5])
    plain = 2 if on_hand(name) else 1
    fine = np.where(shows, np.where(front, CLOSER.get(name, plain), plain), .12)
    return np.where(shows, spread(lambda a, b: side[a] == side[b]), whole), np.where(shows, whole, -1), fine


def unwrap(pieces):
    """Lay all pieces out on one map, which both sides of the body share. Hidden parts get next to no room."""
    P, Q, chart, skins, weight, start = [], [], [], [], [], 0
    for name, p, q, crisp, solid in pieces:
        k, skin, fine = charts(name, p, q, crisp, solid)
        P.append(p + (0, 0, 5000 * len(P)))
        Q.append(q + start)
        chart.append(k + sum(map(len, chart)))
        skins.append(skin)
        weight.append(fine)
        start += len(p)
    P, Q, chart, skins, weight = map(np.concatenate, (P, Q, chart, skins, weight))
    mesh = bpy.data.meshes.new("Map")
    mesh.from_pydata((P / 1000).tolist(), [], Q.tolist())
    ob = bpy.data.objects.new("Map", mesh)
    bpy.context.scene.collection.objects.link(ob)
    ob.modifiers.new("Surface", "SUBSURF").levels = 2
    borders = {}
    for i, f in enumerate(Q):
        for a, b in zip(f, np.roll(f, -1)):
            borders.setdefault((min(a, b), max(a, b)), []).append(chart[i])
    for e in mesh.edges:
        e.use_seam = len(set(borders[tuple(sorted(e.vertices))])) > 1
    layer = mesh.uv_layers.new(name="Map")
    kept = bpy.context.view_layer.objects.active, list(bpy.context.selected_objects)
    for o in kept[1]:
        o.select_set(False)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)

    def edit(*steps):
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        for step, options in steps:
            step(**options)
        bpy.ops.object.mode_set(mode="OBJECT")
        uv = np.zeros(8 * len(Q))
        mesh.uv_layers["Map"].uv.foreach_get("vector", uv)
        return uv.reshape(-1, 4, 2)
    uv = edit((bpy.ops.uv.unwrap, dict(method="MINIMUM_STRETCH", iterations=60, use_subsurf_data=True, margin=.002)))

    def area(c): return np.linalg.norm(np.cross(c[:, 2] - c[:, 0], c[:, 3] - c[:, 1]).reshape(len(c), -1), axis=1) / 2
    flat_area, real = area(uv), area(P[Q])
    for k in np.unique(chart):
        i = chart == k
        uv[i] *= np.sqrt(real[i].sum() / max(flat_area[i].sum(), 1e-12)) * weight[i][0] / 1000
    mesh.uv_layers["Map"].uv.foreach_set("vector", uv.ravel())
    uv = edit((bpy.ops.uv.pack_islands, dict(margin_method="FRACTION", margin=6 / 2048)))
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(mesh)
    for o in kept[1]:
        o.select_set(True)
    bpy.context.view_layer.objects.active = kept[0]
    ends = np.cumsum([len(q) for _, _, q, _, _ in pieces])[:-1]
    return list(zip(np.split(uv, ends), np.split(skins, ends)))


def cover(uv, size):
    """The pixels inside some triangles: their columns, rows, triangles and weights."""
    a = uv * size - .5
    low, high = np.ceil(a.min(1) - 1e-6).astype(int), np.floor(a.max(1) + 1e-6).astype(int)
    wide, tall = (high - low + 1).clip(0).T
    many = wide * tall
    t = np.repeat(np.arange(len(a)), many)
    i = np.arange(len(t)) - np.repeat(np.cumsum(many) - many, many)
    x, y = low[t, 0] + i % wide[t], low[t, 1] + i // wide[t]
    d = a[t] - np.stack([x, y], 1)[:, None]
    cross = lambda u, v: u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]
    w = np.stack([cross(d[:, 1], d[:, 2]), cross(d[:, 2], d[:, 0]), cross(d[:, 0], d[:, 1])], 1)
    total = w.sum(1)
    inside = (np.abs(total) > 1e-12) & ((w * np.sign(total)[:, None]) >= -1e-9).all(1) & (x >= 0) & (y >= 0) & (x < size) & (y < size)
    return x[inside], y[inside], t[inside], (w / np.where(total == 0, 1, total)[:, None])[inside]


def bake(objects, size=SIZE_OF_MAP):
    """The tangent normals of the pieces, on one map, and their gold on another. The broken pieces on his right come as the left
    one again, with its own breaks and its own place on the map."""
    out, filled = np.zeros((size, size, 5)), np.zeros((size, size), bool)
    graph = bpy.context.evaluated_depsgraph_get()
    for name, joint, ob, origin, skins, solid, right, place in objects:
        rig = ob.modifiers.get("Rig")
        if rig:
            rig.show_viewport = False
        layer = ob.data.uv_layers["Map"].uv
        layer.foreach_set("vector", place.ravel())
        ob.data.update()
        graph.update()
        mesh = ob.evaluated_get(graph).to_mesh()
        mesh.calc_tangents(uvmap="Map")
        mesh.calc_loop_triangles()

        def read(items, key, kind, *shape):
            v = np.zeros(len(items) * int(np.prod(shape)), kind)
            items.foreach_get(key, v)
            return v.reshape(-1, *shape)
        P = read(mesh.vertices, "co", np.float32, 3).astype(float) * 1000 + origin
        corner, N, T = (read(mesh.loops, *k) for k in (("vertex_index", np.int32), ("normal", np.float32, 3), ("tangent", np.float32, 3)))
        sign, uv = read(mesh.loops, "bitangent_sign", np.float32), read(mesh.uv_layers["Map"].uv, "vector", np.float32, 2).astype(float)
        tri, face = read(mesh.loop_triangles, "loops", np.int32, 3), read(mesh.loop_triangles, "polygon_index", np.int32)
        ends, sharp = read(mesh.edges, "vertices", np.int32, 2), read(mesh.edges, "use_edge_sharp", bool)
        x, y, t, w = cover(uv[tri], size)

        def at(v): return (v[tri[t]] * w.reshape(-1, 3, *[1] * (v.ndim - 1))).sum(1)
        n, tangent = unit(at(N)), unit(at(T))
        side = sign[tri[t, 0]][:, None] * np.cross(n, tangent)
        skin = np.repeat(skins, len(mesh.polygons) // len(skins))[face]
        seen, m, spot = skin[t] >= 0, n.copy(), at(P[corner])
        # The cuts stay off the edges and the brass seats, where the surface leaves the skin.
        smooth, sheet = np.zeros_like(P), unfit(name, joint, P)
        np.add.at(smooth, corner, N)
        smooth, under = unit(smooth + 1e-9), unit(slope(solid, sheet) + 1e-9)
        along = (smooth * under).sum(1)
        outside = np.clip(solid(*sheet.T) / 1.5 + 1.6, 0, 1) * np.clip((along - .9) / .08, 0, 1)
        mends = [Mend(fit(name, joint, line), *rest, 1.65 if name in ("Chest", "Pelvis", "Thigh") else 1.25) for line, *rest in CRACKS.get(name, lambda: ([], []))()[right]]
        skinny, (wide, medium, small, flat) = outside > .95, KNIFE["hand" if on_hand(name) else CARVED_AS.get(name, "limb")]
        carved = Carved(P[skinny], smooth[skinny], wide, medium, small, .08 if on_hand(name) else 1.5 if name == "Head" else .25, .5 if name == "Pelvis" else .72)
        flats = carved(spot[seen], unit(at(smooth[corner])[seen]))
        m[seen] = unit(m[seen] + (flats - m[seen]) * (flat * at(outside[corner])[seen])[:, None])
        if name in DETAIL:
            slant = DETAIL[name](unfit(name, joint, spot[seen]))
            m[seen] = unit(m[seen] - slant + (slant * m[seen]).sum(1, keepdims=True) * m[seen])
        # Every seam gets a small round: close to the edge of its skin the normals lean out over it.
        width = 1. if on_hand(name) else 2.2
        for k in np.unique(skins[skins >= 0]):
            outer = np.zeros(len(P), bool)
            outer[corner[tri[skin == k]]] = True
            rim, mine = P[ends[sharp & outer[ends].all(1)]], np.flatnonzero(skin[t] == k)
            q, best, lean = spot[mine], np.full(len(mine), 1e3), np.zeros((len(mine), 3))
            for a, b in rim:
                i = np.flatnonzero((np.abs(q - (a + b) / 2) < np.abs(a - b) / 2 + width).all(1))
                r = a + np.clip((q[i] - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)[:, None] * (b - a) - q[i]
                far, over = np.linalg.norm(r, axis=1), np.cross(b - a, n[mine[i]])
                nearer = far < best[i]
                best[i], lean[i] = np.where(nearer, far, best[i]), np.where(nearer[:, None], over * np.sign((over * r).sum(1, keepdims=True)), lean[i])
            close = best < width
            turned = np.radians(62) * (1 - best[close] / width)[:, None]**1.4
            m[mine[close]] = unit(m[mine[close]] * np.cos(turned) + unit(lean[close] + 1e-9) * np.sin(turned))
        far, rub = np.full(len(spot), GOLD_REACH), np.zeros(len(spot))
        if mends:
            far, level, rub = mended(spot, mends)
            m += (unit(at(smooth[corner])) - m) * (.7 * np.clip(.5 - far / .8, 0, 1) * seen)[:, None]  # the gold flows over the cuts
            # Its slopes, softened over a pixel, or the narrow gold turns into a string of beads.
            i, size_of = np.flatnonzero(far < GOLD_REACH - .1), lambda v: np.linalg.norm(np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0])[skin >= 0].reshape(-1, v.shape[2] * 2 - 3), axis=1).sum()
            pixel = np.sqrt(size_of(P[corner[tri]]) / size_of(uv[tri])) / size
            for way, other in ((tangent[i], side[i]), (side[i], tangent[i])):
                rise = lambda k: mended(spot[i] + pixel * (way + k * other), mends)[1] - mended(spot[i] - pixel * (way - k * other), mends)[1]
                m[i] -= way * ((rise(-1) + 2 * rise(0) + rise(1)) / (8 * pixel))[:, None]
            lean = settled(spot, mends)
            m = unit(m + lean - (lean * n).sum(1, keepdims=True) * n)
        out[y, x], filled[y, x] = np.stack([(m * tangent).sum(1), (m * side).sum(1), (m * n).sum(1), far, rub], 1), True
        ob.evaluated_get(graph).to_mesh_clear()
        if rig:
            rig.show_viewport = True
    full = filled.mean()
    for _ in range(6):  # past the edge of every chart, so that filtering never reads the background
        total, near = np.zeros_like(out), np.zeros((size, size))
        for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
            before = np.roll(out, step, axis)
            # The distance keeps changing at the same pace, or a line that crosses from chart to chart gets a notch.
            before[..., 3] = np.where(np.roll(filled, 2 * step, axis), 2 * before[..., 3] - np.roll(out[..., 3], 2 * step, axis), before[..., 3])
            total += before * np.roll(filled, step, axis)[..., None]
            near += np.roll(filled, step, axis)
        grow = ~filled & (near > 0)
        out[grow], filled = (total[grow] / near[grow][:, None]), filled | grow
    out[~filled] = 0, 0, 1, GOLD_REACH, 0
    return unit(out[..., :3]), out[..., 3:], full


def picture(name, values):
    """A map packed with the .blend and saved beside it."""
    old = bpy.data.images.get(name)
    if old:
        bpy.data.images.remove(old)
    image = bpy.data.images.new(name, len(values), len(values), alpha=False)
    image.colorspace_settings.name = "Non-Color"
    pixels = np.ones((*values.shape[:2], 4), np.float32)
    pixels[..., :values.shape[2]] = np.round(np.clip(values, 0, 1) * 255) / 255
    image.pixels.foreach_set(pixels.ravel())
    image.filepath_raw, image.file_format = str(WORK / f"{name}.png"), "PNG"
    image.save()
    return image


def texture(normals, mends):
    """Put the maps on the porcelain: how it turns the light, where it is gold and where that is rubbed off."""
    tree = bpy.data.materials["Porcelain"].node_tree
    for node in [n for n in tree.nodes if n.bl_idname not in ("ShaderNodeBsdfPrincipled", "ShaderNodeOutputMaterial")]:
        tree.nodes.remove(node)
    surface = tree.nodes["Principled BSDF"]

    def add(kind, x, y, **settings):
        node = tree.nodes.new("ShaderNode" + kind)
        node.location = x, y
        for key, value in settings.items():
            setattr(node, key, value)
        return node

    def link(a, b): tree.links.new(a, b)
    turned, normal = add("TexImage", -900, -300, image=picture("PianistNormal", normals * .5 + .5)), add("NormalMap", -300, -300, uv_map="Map")
    link(turned.outputs["Color"], normal.inputs["Color"])
    link(normal.outputs["Normal"], surface.inputs["Normal"])
    far, sides = add("TexImage", -1200, 200, image=picture("PianistGold", np.dstack([mends[..., 0] / (2 * GOLD_REACH) + .5, mends[..., 1]]))), add("SeparateColor", -900, 200)
    edge_of = add("MapRange", -480, 300)
    link(far.outputs["Color"], sides.inputs["Color"])
    link(sides.outputs["Red"], edge_of.inputs["Value"])
    for key, value in zip(("From Min", "From Max", "To Min", "To Max"), (.5 + .15 / (2 * GOLD_REACH), .5 - .15 / (2 * GOLD_REACH), 0, 1)):
        edge_of.inputs[key].default_value = value
    colour, worn = add("Mix", -200, 300, data_type="RGBA"), add("Mix", -480, 480, data_type="RGBA")
    colour.inputs[6].default_value, worn.inputs[6].default_value, worn.inputs[7].default_value = (*PORCELAIN, 1), (*GOLD, 1), (.012, .01, .01, 1)
    # Powdered gold also glows in light it doesn't mirror, and the lacquer under it is no metal.
    shiny, metal, dull, rough = add("MapRange", -480, 100), add("Math", -200, 120, operation="MULTIPLY"), add("MapRange", -480, -100), add("Mix", -200, -40)
    shiny.inputs["To Min"].default_value, shiny.inputs["To Max"].default_value = .7, 0
    dull.inputs["To Min"].default_value, dull.inputs["To Max"].default_value, rough.inputs[2].default_value = .36, .25, GLAZE
    for a, b in ((sides.outputs["Green"], worn.inputs[0]), (worn.outputs[2], colour.inputs[7]), (edge_of.outputs[0], colour.inputs[0]), (colour.outputs[2], surface.inputs["Base Color"]),
                 (sides.outputs["Green"], shiny.inputs["Value"]), (shiny.outputs[0], metal.inputs[0]), (edge_of.outputs[0], metal.inputs[1]), (metal.outputs[0], surface.inputs["Metallic"]),
                 (sides.outputs["Green"], dull.inputs["Value"]), (dull.outputs[0], rough.inputs[3]), (edge_of.outputs[0], rough.inputs[0]), (rough.outputs[0], surface.inputs["Roughness"])):
        link(a, b)


# --- The figure --------------------------------------------------------------------------------------------------------

# name, cage, the bone that carries it
BODY = (("Pelvis", pelvis_cage, "pelvis"), ("HipSocket", hip_socket_cage, "pelvis"), ("HipCore", hip_core_cage, "hip"), ("HipPin", hip_pin_cage, "hip"),
        ("WaistCore", waist_core_cage, "pelvis"), ("ChestCore", chest_core_cage, "chest"), ("Chest", chest_cage, "chest"),
        ("NeckCore", neck_core_cage, "neck"), ("Neck", neck_cage, "neck"), ("HeadCore", head_core_cage, "head"), ("Head", head_cage, "head"),
        ("ShoulderSocket", shoulder_socket_cage, "chest"), ("ShoulderCore", shoulder_core_cage, "shoulder"), ("UpperArm", upper_arm_cage, "shoulder"),
        ("ElbowCore", elbow_core_cage, "shoulder"), ("ElbowCap", elbow_cap_cage, "elbowcap"), ("ElbowCapBack", elbow_cap_back_cage, "elbowcap"),
        ("ElbowDisc", elbow_disc_cage, "elbowcap"), ("ForearmCore", forearm_core_cage, "elbow"), ("Forearm", forearm_cage, "elbow"), ("WristCore", wrist_core_cage, "twist"),
        ("Thigh", thigh_cage, "hip"), ("KneeCore", knee_core_cage, "hip"), ("Kneecap", kneecap_cage, "kneecap"), ("KneecapBack", kneecap_back_cage, "kneecap"),
        ("KneeDisc", knee_disc_cage, "kneecap"), ("ShinCore", shin_core_cage, "knee"), ("Shin", shin_cage, "knee"), ("AnkleCore", ankle_core_cage, "knee"), ("Foot", foot_cage, "ankle"))
HAND = (("Palm", palm_cage, "hand"), *((f"{FINGERS[k].title()}Middle", lambda k=k: middle_cage(k), k + "2") for k in FINGERS),
        *((f"{FINGERS[k].title()}Tip", lambda k=k: tip_cage(k), k + "3") for k in FINGERS), ("Thumb", thumb_cage, "T2"))


def made_of(name):
    """Black inside, brass on the hinges and porcelain, which the map is for, everywhere else."""
    return "Ebony" if name.endswith(("Core", "Socket", "Back")) else "Brass" if name.endswith(("Pin", "Disc")) else "Porcelain"



GLAZE = .2  # how rough the ivory is


def materials():
    for name, colour, rough, metal, shown in (("Porcelain", PORCELAIN, GLAZE, 0, (.86, .8, .69)), ("Ebony", EBONY, .14, 0, (.014, .014, .017)),
                                              ("Brass", BRASS, .24, 1, (.62, .4, .13))):
        shader = bpy.data.materials.get(name) or bpy.data.materials.new(name)
        shader.use_nodes = shader.use_backface_culling = True
        surface = shader.node_tree.nodes["Principled BSDF"]
        for key, value in (("Base Color", (*colour, 1)), ("Roughness", rough), ("Metallic", metal)):
            surface.inputs[key].default_value = value
        shader.diffuse_color, shader.roughness = (*shown, 1), rough  # what solid shading shows


def put(name, p, q, crisp, uv, bone, mirror=None):
    """A cage in metres with its subdivision surface. Its origin is the joint that carries it."""
    M = JOINTS[bone][1].copy()
    p, q, uv = (p * mirror, q[:, ::-1], uv[:, ::-1]) if mirror else (p, q, uv)
    if not is_hand(bone):
        p = p - M[:3, 3]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata((p / 1000).tolist(), [], q.tolist())
    mesh.shade_smooth()
    mesh.uv_layers.new(name="Map").uv.foreach_set("vector", uv.ravel())
    crisp, crease = {tuple(sorted(map(int, e))) for e in crisp}, mesh.edge_creases_ensure()
    for e in mesh.edges:
        if tuple(sorted(e.vertices)) in crisp:
            e.use_edge_sharp, crease.data[e.index].value = True, 1
    mesh.materials.append(bpy.data.materials[made_of(name.split(".")[0])])
    ob = bpy.data.objects.new(name, mesh)
    bpy.data.collections["Pianist"].objects.link(ob)
    M[:3, 3] /= 1000
    ob.matrix_world = Matrix(M.tolist())
    return ob


def carry(ob, bone):
    """Hang a rigid piece from its bone, where it stands."""
    rig, world = bpy.data.objects["Pianist"], ob.matrix_world.copy()
    rest = rig.data.bones[bone]
    ob.parent, ob.parent_type, ob.parent_bone = rig, "BONE", bone
    ob.matrix_parent_inverse = (rig.matrix_world @ rest.matrix_local @ Matrix.Translation((0, rest.length, 0))).inverted()
    ob.matrix_basis = world


def skin(ob, weights, side):
    rig = bpy.data.objects["Pianist"]
    total = sum(weights.values())
    for joint, w in weights.items():
        group = ob.vertex_groups.new(name=joint if joint in JOINTS else f"{named(joint)}.{side}")
        for i, value in enumerate(w / total):
            if value > .001:
                group.add([i], float(value), "REPLACE")
    ob.parent = rig
    modifier = ob.modifiers.new("Rig", "ARMATURE")
    modifier.object, modifier.use_deform_preserve_volume = rig, True


def smooth(ob):
    surface = ob.modifiers.new("Surface", "SUBSURF")
    surface.levels, surface.render_levels = 2, 3


def armature():
    data = bpy.data.armatures.new("Pianist")
    rig = bpy.data.objects.new("Pianist", data)
    bpy.data.collections["Pianist"].objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for bone, (parent, M) in JOINTS.items():
        joint = data.edit_bones.new(bone)
        joint.tail = 0, .03, 0
        joint.matrix = Matrix(bone_matrix(M, bone).tolist())
        if parent:
            joint.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    data.display_type, rig.hide_render = "STICK", True
    return rig


HEAVIEST = 600  # faces in any one cage


def clean():
    """Stop unless every piece is a light cage of quads. Dense meshes are only for baking and never stay on him."""
    for ob in bpy.data.collections["Pianist"].objects:
        if ob.type == "MESH":
            faces, sides = len(ob.data.polygons), {len(p.vertices) for p in ob.data.polygons}
            if sides != {4} or faces > HEAVIEST or {m.type for m in ob.modifiers} - {"ARMATURE", "SUBSURF"}:
                raise RuntimeError(f"{ob.name} is not clean: {faces} faces with {sorted(sides)} sides, {[m.type for m in ob.modifiers]}")


def remove(ob):
    data = ob.data
    bpy.data.objects.remove(ob)
    (bpy.data.armatures if isinstance(data, bpy.types.Armature) else bpy.data.meshes).remove(data)


def build(*only, mapped=True):
    """The figure in a collection of its own, standing at frame 1 and at the piano at frame 40. Anything already in that
    collection is replaced.

    While shaping, build("Thigh", "Shin") replaces just those pieces on the rig that is there, and build(mapped=False) all of
    them with a new rig. Both leave out the normal map, which is most of the wait, and those pieces are smooth until the next
    whole build().
    """
    unknown = set(only) - {name for name, _, _ in BODY + HAND}
    if unknown:
        raise ValueError(f"No such piece: {sorted(unknown)}")
    group, chosen = bpy.data.collections.get("Pianist"), [piece for piece in BODY + HAND if not only or piece[0] in only]
    if not group:
        group = bpy.data.collections.new("Pianist")
        bpy.context.scene.collection.children.link(group)
    for ob in list(group.objects):
        if not only or ob.name.split(".")[0] in only:
            remove(ob)
    materials()
    if not only:
        armature()
    pieces, baked, mapped, own, joints = [], [], mapped and not only, {}, {name: joint for name, _, joint in chosen}
    for name, make, _ in chosen:
        c, solid = make()
        q = outward(c.p, c.q, solid)
        pieces.append((name, cage(c.p, q, c.crisp), q, c.crisp, solid, c.p))
    # Without a map every corner is at its origin, where the picture is flat.
    maps = {piece[0]: (np.zeros((len(piece[2]), 4, 2)), None) for piece in pieces}
    if mapped:
        glazed = [piece[:5] for piece in pieces if made_of(piece[0]) == "Porcelain"]
        broken = [piece for piece in glazed if piece[0] in CRACKS and joints[piece[0]] not in SPINE]
        laid = unwrap(glazed + broken)
        maps.update(zip([piece[0] for piece in glazed], laid))
        own = {piece[0]: uv for piece, (uv, _) in zip(broken, laid[len(glazed):])}  # his right breaks elsewhere
    for (name, make, joint), (_, p, q, crisp, solid, given) in zip(chosen, pieces):
        p, (uv, skins) = fit(name, joint, p), maps[name]
        if joint in SPINE:
            sides = {"": None}
        else:
            sides = {".L": (-1, 1, 1), ".R": None} if (name, make, joint) in HAND else {".L": None, ".R": (-1, 1, 1)}
        for side, mirror in sides.items():
            if (name, make, joint) in HAND:
                bone, mirror = f"{named(joint)}{side}", mirror and (1, -1, 1)
            else:
                bone = joint + side
            ob = put(name + side, p, q, crisp, own.get(name, uv) if side == ".R" else uv, bone, mirror)
            if not mirror and made_of(name) == "Porcelain":
                for right, place in ((1, own.get(name)), (0, uv)):
                    if place is not None:
                        baked.append((name, joint, ob, 0 if is_hand(bone) else JOINTS[bone][1][:3, 3], skins, solid, right, place))
            if name in BENDS:
                skin(ob, BENDS[name](given), side[1:])
            else:
                carry(ob, bone)
            smooth(ob)
    full = None
    if mapped:
        normals, mends, full = bake(baked)
        texture(normals, mends)
    animate()
    place_bench()
    clean()
    return full


def shipped():
    """The porcelain as a file can hold it: the carving and the mends as its normal map, and the distance to the gold and
    where it is rubbed off where the colour's picture goes. The app draws both from that."""
    shader = bpy.data.materials.new("Glazed")
    shader.use_nodes = shader.use_backface_culling = True
    tree = shader.node_tree
    surface = tree.nodes["Principled BSDF"]
    surface.inputs["Roughness"].default_value, surface.inputs["Metallic"].default_value = GLAZE, 0
    ivory, far, turned, normal = (tree.nodes.new("ShaderNode" + kind) for kind in ("Mix", "TexImage", "TexImage", "NormalMap"))
    ivory.data_type, ivory.blend_type, ivory.inputs[0].default_value, ivory.inputs[7].default_value = "RGBA", "MULTIPLY", 1, (*PORCELAIN, 1)
    # The exporter keeps a WebP it is given.
    exact = far.image = bpy.data.images.load(str(WORK / "PianistGold.png"))
    exact.name, exact.colorspace_settings.name = "PianistGoldExact", "Non-Color"
    exact.pixels[0]  # reads the file, or there is nothing to save
    exact.filepath_raw, exact.file_format = str(WORK / "PianistGold.webp"), "WEBP"
    exact.save(quality=100)
    turned.image, normal.uv_map = bpy.data.images["PianistNormal"], "Map"
    for a, b in ((far.outputs["Color"], ivory.inputs[6]), (ivory.outputs[2], surface.inputs["Base Color"]),
                 (turned.outputs["Color"], normal.inputs["Color"]), (normal.outputs["Normal"], surface.inputs["Normal"])):
        tree.links.new(a, b)
    return shader


def pads():
    """The middle and the radius of the round pad each finger touches a key with, in the frame of its last joint."""
    out, slopes = {}, np.radians(np.arange(30, 82, 4))
    for f, p in fingertips().items():
        x, _, z = np.array([p[(p[:, 2] * np.cos(a) - p[:, 0] * np.sin(a)).argmin()] for a in slopes]).T
        (a, b, c), *_ = np.linalg.lstsq(np.stack([2 * x, 2 * z, np.ones(len(x))], 1), x**2 + z**2, rcond=None)
        out[f] = np.array([a, 0, b]), np.sqrt(c + a * a + b * b)
    return out


def bound(turned):
    """A copy of his bones that rests as he sits, so his skin bends little from there, with a bone in the middle of every pad
    and where his right heel and sole touch the floor and the pedal."""
    rig = bpy.data.objects["Pianist"]
    copy = bpy.data.objects.new("Bones", rig.data.copy())
    bpy.context.scene.collection.objects.link(copy)
    bpy.context.view_layer.update()  # gives it a pose
    for bone in copy.pose.bones:
        bone.matrix_basis = rig.pose.bones[bone.name].matrix_basis.copy()
    bpy.context.view_layer.objects.active = copy
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode="EDIT")
    bones = copy.data.edit_bones
    for f, (at, _) in pads().items():
        for side in SIDES:
            last = bones[f"{named(f + '3')}.{side}"]
            pad = bones.new(f"{named(f + '3')[:-1]}pad.{side}")
            # A bone lies along y, where the finger's own frame has x. His left hand is the right one mirrored.
            pad.head = last.matrix @ Vector((0, at[0] / 1000, at[2] / 1000))
            pad.tail, pad.parent = pad.head + Vector((0, 0, .005)), last
    foot = seated()["ankle.R"]
    for name, point in zip(("heel", "sole"), on_pedal()[1:]):
        spot = bones.new(name + ".R")
        spot.head = Vector((foot @ [*point, 1])[:3] / 1000)
        spot.tail, spot.parent = spot.head + Vector((0, 0, .005)), bones["ankle.R"]
    bpy.ops.object.mode_set(mode="OBJECT")
    copy.data.transform(turned)
    return copy


def export(path, level=1):
    """The figure as he sits, as one mesh on his bones for the app, which faces the keys along -z with the treble at +x.
    Nothing is compressed yet. pack_pianist.py does that."""
    clean()
    scene = bpy.context.scene
    frame = scene.frame_current
    scene.frame_set(SEATED)
    kept, graph = bpy.context.selected_objects, bpy.context.evaluated_depsgraph_get()
    pieces = [ob for ob in bpy.data.collections["Pianist"].objects if ob.type == "MESH"]
    for ob in pieces:
        ob.modifiers["Surface"].levels = level
    graph.update()
    copies, turned = [], Matrix.Rotation(np.pi, 4, "Z")
    for ob in pieces:
        seen = ob.evaluated_get(graph)
        copy = bpy.data.objects.new("Pianist." + ob.name, bpy.data.meshes.new_from_object(seen, preserve_all_data_layers=True, depsgraph=graph))
        copy.data.transform(turned @ seen.matrix_world)
        if ob.parent_bone:
            copy.vertex_groups.new(name=ob.parent_bone).add(range(len(copy.data.vertices)), 1, "REPLACE")
        bpy.context.scene.collection.objects.link(copy)
        copies.append(copy)
    for ob in pieces:
        ob.modifiers["Surface"].levels = 2
    bpy.ops.object.select_all(action="DESELECT")
    bones = bound(turned)
    for copy in copies:
        copy.select_set(True)
    whole = bpy.context.view_layer.objects.active = copies[0]
    meshes = [copy.data for copy in copies[1:]]
    bpy.ops.object.join()
    whole.name, triangles, glazed = "Pianist", sum(len(p.vertices) - 2 for p in whole.data.polygons), shipped()
    for slot in whole.material_slots:
        if slot.material.name == "Porcelain":
            slot.material = glazed
    whole.parent = whole.modifiers.new("Rig", "ARMATURE").object = bones
    bones.select_set(True)
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    if "FINISHED" not in bpy.ops.export_scene.gltf(
            filepath=str(path), export_format="GLB", use_selection=True, export_yup=True, export_normals=True, export_texcoords=True,
            export_image_format="AUTO", export_animations=False, export_skins=True, export_morph=False,
            export_cameras=False, export_lights=False, check_existing=False):
        raise RuntimeError("Pianist export failed")
    whole_mesh = whole.data
    bpy.data.objects.remove(whole)
    remove(bones)
    for mesh in (whole_mesh, *meshes):
        bpy.data.meshes.remove(mesh)
    bpy.data.materials.remove(glazed)
    bpy.data.images.remove(bpy.data.images["PianistGoldExact"])
    for ob in kept:
        ob.select_set(True)
    scene.frame_set(frame)
    return {"triangles": triangles, "bytes": Path(path).stat().st_size}


if __name__ == "__main__":
    if bpy.app.background:
        bpy.ops.wm.read_factory_settings(use_empty=True)
    build()
    if bpy.app.background:
        target = Path(sys.argv[sys.argv.index("--") + 1]) if "--" in sys.argv else WORK / "Pianist.blend"
        target.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(target.resolve()))
        print(export(target.with_name("pianist-raw.glb").resolve()))
