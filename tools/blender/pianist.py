"""Sonata's Pianist: an original faceless porcelain mannequin, 1.80 m tall.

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
from mathutils import Matrix

ROOT = Path(__file__).resolve().parents[2] if "__file__" in globals() else Path(bpy.data.filepath).parents[3]
WORK = ROOT / "assets/character/pianist"
PORCELAIN = (.80, .715, .685)  # linear, unlit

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
leg = Loft(leg_middle, LEG_OUT, LEG_IN, LEG_FRONT, LEG_BACK, .5, 2.25, 2.25)

HIP = 30 * K, float(Y(1131)), float(Z(452))
KNEE = float(leg_middle(Z(640))), float(Y(1140.5)), float(Z(641))
ANKLE = 25.4 * K, float(Y(1148)), float(Z(837))
# The thigh ends in a dome that stays under the pelvis when he sits.
HIP_DOME, HIP_MIDDLE = np.array([29, 32.5, 38.5]) * K, (35 * K, HIP[1], HIP[2])

GROIN = par({0:467.5,4:467.3,6.5:466.3,8.7:464,14.5:456,19.4:448,24.9:440,32:432,41.6:424,46.5:421.6,50:420.7,55:420.3,75:420.3})
BUTTOCK = par({0:461.4,8:462,12:461.3,18:459,23:456,28:453,35.3:448,43:440,48.3:432,52.5:425.5,56:421.5,60:419.5,75:419})
KNEE_SEAM = ring({0:623.6,15:624.2,30:626.2,44:629.4,56:631.8,68:632,80:629.8,94:626,108:623.6,130:622.4,150:622,180:621.6,210:622,230:622.4,252:623.6,266:626,280:629.8,292:632,304:631.8,316:629.4,330:626.2,345:624.2}, KNEE[0], float(Y(1138)), 18.5, 23.5, 9)
ANKLE_SEAM = ring({0:824.5,30:825.4,60:828.5,90:832.6,115:832.3,148:830,180:828.6,212:830,245:832.3,270:832.6,300:828.5,330:825.4}, ANKLE[0], ANKLE[1], 13.5, 17.5)


def hip_seam(x, y):
    a, w = np.abs(x) / K, sstep((y / K + MIDDLE - 1112) / 38)
    return Z(GROIN(a) * (1 - w) + BUTTOCK(a) * w)


def hip_dome(x, y, z):
    """The hollow the thigh turns in, never closer than 3.6 mm to the pelvis's skin."""
    return smax(egg(x, y, z, HIP_MIDDLE, HIP_DOME, 2.5), trunk(x, y, np.maximum(z, Z(436))) + 3.6, 4)


def thigh_ball(x, y, z): return smax(hip_dome(x, y, z) + 1.6, leg(x, y, z) + 1, 4)
KNEE_BALL = KNEE[0], float(Y(1137.3)), KNEE[2]
def knee(x, y, z): return egg(x, y, z, KNEE_BALL, (17 * K, 20.5 * K, 34 * K), 2.4)
def ankle(x, y, z): return egg(x, y, z, ANKLE, (11.5 * K, 15 * K, 23 * K), 2.4)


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


def waist_seam(x, y):
    c = y / K
    return Z(375.8 + np.where(c < 0, 10.4 * np.minimum((c / 43)**2, 1.3), 5.2 * np.minimum((c / 22)**2, 1.3)))


def waist(x, y, z):
    return trunk(x, y, z) + 12 * sstep((z - Z(326)) / 50)  # narrower inside the chest, which leans over it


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
def neck_ball(x, y, z): return egg(x, y, z, NECK_BALL, (13 * K, 14 * K, 13 * K), 2.5)


CROWN = 89.9
HEAD_WIDTH = Dome(CROWN, {89.9:0,91:8.3,94:16.1,97:20.7,100:23.9,103:26.5,106:28.3,109:29.8,112:31,115:31.8,118:32.3,121:32.7,124:32.8,127:32.8,130:32.6,133:32.2,136:31.7,139:30.9,142:30,145:29.1,148:28.1,151:27,154:25.7,157:24.3,160:23,163:21.6,166:19.6,169:16.9,172:13.7,175:9.8,177:6.6,178.5:4,180:2,186:1}, False, .12)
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

ELBOW, ELBOW_SIZE = (88.8 * K, float(Y(1153.6)), float(Z(356))), (12.3 * K, 14 * K, 14 * K)
WRIST, WRIST_SIZE = (100.4 * K, float(Y(1131.3)), float(Z(474))), (19, 22, 20)
UPPER_SEAM = ring({0:350.4,30:349.6,60:349.4,90:349.8,135:354,180:358.3,225:358.5,270:356.2,300:354.4,330:352}, ELBOW[0], ELBOW[1], 13.4, 14.8, 5)
LOWER_SEAM = ring({0:361.2,30:360,60:356,90:351.4,120:354.5,150:359.2,180:360.6,210:361,240:360.4,270:357.8,300:359.6,330:361.2}, ELBOW[0], ELBOW[1], 13.4, 14.8, 5)
def wrist_seam(x, y): return Z(473.9 + .2 * (y - WRIST[1]) / K - .09 * (x - WRIST[0]) / K)  # flat, like the sheet's close view


def upper_arm(x, y, z): return smax(arm(x, y, z), z - Z(ARM_TOP - .4), 4)


def forearm(x, y, z): return arm(x, y, z) + .2


def elbow(x, y, z): return egg(x, y, z, ELBOW, ELBOW_SIZE, 2.2)
def wrist(x, y, z): return egg(x, y, z, WRIST, WRIST_SIZE, 2)


# --- Hands -------------------------------------------------------------------------------------------------------------
# A right hand, wrist at the origin: x to the fingertips, y to the thumb and z out of the back. The knuckles have to bend
# without a seam, so the palm carries the first phalanx of every finger as one skinned mesh. The rest are rigid pieces.

FINGERS = {"I": "index", "M": "middle", "R": "ring", "P": "little"}
SIZE = {"I": 1., "M": 1.03, "R": .98, "P": .88}
KNUCKLE = {"I": (98, 28.5, 3), "M": (104, 9.8, 6), "R": (98, -9.3, 4.5), "P": (88, -27.5, 0)}
PHALANX = {"I": (49, 29, 25.5), "M": (53, 32.5, 27), "R": (49.5, 31, 26.5), "P": (40.5, 24.5, 24), "T": (55, 36.5, 31)}
THUMB_ROOT = np.array([27, 19, -15.])
THUMB, FIRST, SECOND, GAP, WALL = 7.8, 6.95, 5.3, .4, .42  # joint radii, the seams and the sleeves around them
CUTS = 3.2, 1.4, -1.6  # how far the sleeves of the middle, end and thumb joints are cut back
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
    if f == "P":  # no seam at its middle joint, so both phalanges run on
        W = along([-6, 0, 12, 26, L-4, L+4], [9.4*s, 9.4*s, 9.1*s, 8.3*s, 7.6*s, 7.4*s])
        D = along([-6, 0, 14, 27, L-4, L+4], [8.5*s, 8.5*s, 8*s, 7.6*s, 7.5*s, 7.3*s])
        V = along([-6, 0, 12, 26, L-4, L+4], [8.4*s, 8.6*s, 8.5*s, 8.1*s, 7.5*s, 7.3*s])
        return smax(tube(x, y, z, W, D, V), x - L, 2)
    e = FIRST * s + GAP + WALL
    W = along([-6, 0, 12, 28, L-7, L+4], [9.4*s, 9.4*s, 9.2*s, 8.6*s, e, e])
    D = along([-6, 0, 14, 28, L-6, L+4], [8.5*s, 8.5*s, 8.2*s, 7.9*s, e+.05, e+.05])
    V = along([-6, 0, 12, 26, L-5, L+4], [8.4*s, 8.7*s, 8.7*s, 8.3*s, e, e])
    return tube(x, y, z, W, D, V)


def little_middle(x, y, z):
    s, L = SIZE["P"], PHALANX["P"][1]
    e, xs = SECOND * s + GAP + WALL, [-4, 0, 8, L*.55, L-5, L+4]
    W, D, V = (along(xs, v + [e, e]) for v in ([7.4*s, 7.4*s, 7.3*s, 7*s], [7.3*s, 7.3*s, 7.1*s, 6.7*s], [7.4*s, 7.4*s, 7.3*s, 7*s]))
    return smax(tube(x, y, z, W, D, V), -x, 2)


def wrist_ball(x, y, z): return egg(x, y, z, (0, 0, 0), [WRIST_SIZE[i] for i in (2, 1, 0)], 2)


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
        t = first_phalanx(k, X, V, W)
        if k == "P":
            t = smin(t, little_middle(*local(BUILT["P2"], x, y, z)), 2.5)
            t = smin(t, ball(x, y, z, BUILT["P2"][:3, 3], 7.2 * SIZE[k]), 2)
        t = smax(t, -7 - X, 6)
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
        for a, b in ((a, b), (b, b + r * (30 if f == "P" else 6))):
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
    t = sstep((local(BUILT["P2"], *p.T)[0] + 7) / 14)
    w["P2"], w["P1"] = w["P1"] * t, w["P1"] * (1 - t)
    X, V, W = local(BUILT["T1"], *p.T)
    around = np.exp(-np.maximum(np.sqrt(V**2 + W**2) - 12.5, 0)**2 / (2 * 7.5**2))
    w["T1"] = sstep((X - 2) / 34) * around * (1 - np.clip(sum(w.values()), 0, 1))
    w["hand"] = np.clip(1 - sum(w.values()), 0, 1)
    return w


def thumb_weights(p):
    t = sstep((local(TIP, *p.T)[0] + 7) / 14)
    return {"T2": 1 - t, "T3": t}


# --- Bends -------------------------------------------------------------------------------------------------------------
# A piece bends near its joints like one skin with its neighbour, so a seam stays closed at any angle. Every point's share
# of each joint depends only on where it stands.

HINGE = HIP[0], HIP[1] - 30, HIP[2] + 20  # the hip turns forward of its middle, which keeps the lap open
BEND = {"hip": 85, "knee": 50, "elbow": 42}  # how far a bend reaches to each side of its joint


def chain(joints, *turns):
    """Shares for a row of joints from how far each one after the first has taken over."""
    w, left = {}, 1.
    for joint, t in zip(joints[:0:-1], turns[::-1]):
        w[joint], left = left * t, left * (1 - t)
    return {joints[0]: left, **w}


def past(joint, d):
    t = np.clip(d / (2 * BEND[joint]) + .5, 0, 1)
    return (t + sstep(t)) / 2


def spine_bends(joints, low, high):
    """Even turns from one height to another."""
    def shares(p):
        a, b = low(*p[:, :2].T), high(*p[:, :2].T)
        t = (len(joints) - 1) * (p[:, 2] - a) / (b - a)
        return chain(joints, *(sstep(t - i) for i in range(len(joints) - 1)))
    return shares


def pelvis_bends(p):
    x, y, z = p.T
    t, left = past("hip", hip_seam(x, y) - z), sstep(x / 20 + .5)
    return {"pelvis": 1 - t, "hip.L": t * left, "hip.R": t * (1 - left)}


def leg_bends(p):
    x, y, z = p.T
    return chain(("pelvis", "hip", "knee", "ankle"), past("hip", hip_seam(x, y) - z), past("knee", KNEE[2] - 5 - z), sstep((ANKLE_SEAM(x, y) - z) / 60 + 1))


def arm_bends(p):
    x, y, z = p.T
    # The arm starts flat against the chest, and that end stays with it.
    free = np.hypot(np.maximum(x - CHEST_SIDE(z), 0), np.maximum(Z(250) - z, 0))
    # The two seams close on the ball between them: behind, where the bend stretches the skin, and in front, where it folds.
    a, b = UPPER_SEAM(x, y), LOWER_SEAM(x, y)
    off = z - (a + b) / 2
    back = sstep((y - ELBOW[1]) / 15 + .5)
    held = np.clip(off, (b - a) / 2, (a - b) / 2) * (2 * back - .8 * (1 - back))
    # An elbow only hinges. The forearm turns the hand over by twisting along its length, and its thick end stays put.
    along = (ELBOW[2] - z) / (ELBOW[2] - WRIST[2])
    return chain(("chest", "shoulder", "elbow", "twist", "hand"), sstep(free / 65), past("elbow", ELBOW[2] - z + held),
                 sstep((along - .15) / .8), sstep((WRIST[2] - z) / 120 + 1))


BENDS = {"Pelvis": pelvis_bends, "Waist": spine_bends(("pelvis", "waist"), waist_seam, chest_hem),
         "Chest": spine_bends(("waist", "chest"), chest_hem, lambda x, y: Z(265)),
         "Neck": spine_bends(("chest", "neck", "head"), collar_seam, jaw_seam),
         "Thigh": leg_bends, "Shin": leg_bends, "UpperArm": arm_bends, "Forearm": arm_bends, "Palm": palm_weights, "Thumb": thumb_weights}


# --- Joints ------------------------------------------------------------------------------------------------------------
# One armature. The body's bones stand upright, so in the glTF every one of them rests without a rotation.

SIDES = {"L": 1, "R": -1}
FLIP, FLIP_HAND = np.diag([-1., 1, 1, 1]), np.diag([1., -1, 1, 1])
UPRIGHT = np.array([[1., 0, 0], [0, 0, -1], [0, 1, 0]])  # bone axes in the figure's frame
FORWARD = np.array([[0., 1, 0], [-1, 0, 0], [0, 0, 1]])  # and in a finger's, whose bone runs along x
SPINE = {"pelvis": (0, *HINGE[1:]), "waist": (0, float(Y(1131)), float(Z(376))), "chest": (0, float(Y(1134)), float(Z(334))),
         "neck": (0, float(Y(1149)), float(Z(207))), "head": HEAD}
LIMBS = {"shoulder": ("chest", SHOULDER), "elbow": ("shoulder", ELBOW), "twist": ("elbow", ELBOW), "hand": ("twist", WRIST),
         "hip": ("pelvis", HINGE), "knee": ("hip", KNEE), "ankle": ("knee", ANKLE)}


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
# The sheet gets his limbs wrong: knees and ankles too high, hands too long and feet too short. Each bone gets the length
# it has on slim men of 1.80 m in ANSUR II, and every thickness stays the sheet's.

STRETCH = {"shoulder": 1.04, "elbow": 1.034, "twist": 1.034, "hand": .91, "hip": 1.019, "knee": .962, "ankle": .832}  # along each bone
LOWER = {"pelvis": 25, "waist": 16}  # the trunk takes up what the legs lose, between the hem and the hips
FOOT = 1.14  # from heel to toe
AFTER = {"shoulder": "elbow", "elbow": "hand", "twist": "hand", "hip": "knee", "knee": "ankle"}


def moved(bone, p):
    """Points that follow one bone, from the sheet's lengths to his own."""
    name, _, side = bone.partition(".")
    at, to = SHEET[bone][1][:3, 3], JOINTS[bone][1][:3, 3]
    if name in SPINE:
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


def pose(posed):
    """Move every bone to a matrix in the figure's frame, in millimetres. Bones left out follow their parent."""
    rig, posed = bpy.data.objects["Pianist"], dict(posed)
    for bone, (parent, rest) in JOINTS.items():
        if bone not in posed:
            posed[bone] = posed[parent] @ np.linalg.inv(JOINTS[parent][1]) @ rest if parent else rest
        R, P = bone_matrix(rest, bone), bone_matrix(posed[bone], bone)
        if parent:
            R = np.linalg.inv(bone_matrix(JOINTS[parent][1], parent)) @ R
            P = np.linalg.inv(bone_matrix(posed[parent], parent)) @ P
        rig.pose.bones[bone].matrix_basis = Matrix((np.linalg.inv(R) @ P).tolist())
    bpy.context.view_layer.update()
    return posed


def hand_pose(side, wrist, angles):
    """The bones of one hand, from its wrist as a right hand's matrix and its finger angles."""
    out = {f"hand.{side}": sided(wrist, side)}
    out.update({f"{named(j)}.{side}": sided(wrist @ M, side) for j, M in hand_frames(angles).items()})
    return out


def standing(): return {k: M for side in SIDES for k, M in hand_pose(side, JOINTS["hand.R"][1], HANGING).items()}


# --- At the piano ------------------------------------------------------------------------------------------------------
# Heights and distances are Sonata's own, in its world's millimetres: y is the distance from the keyboard's hidden end
# toward the player. The angles come from the sheet's seated view.

SEAT, KEYS = 480, 715.7  # the bench and the naturals' tops
LEAN = {"pelvis": 7, "waist": 14, "chest": 36, "neck": 29, "head": 31}  # degrees forward from the standing figure
SITTING = 0, 680, SEAT + 94  # the hip hinges
# Each hand: the wrist's place, its yaw toward the thumb and droop, and the naturals under its five fingers, counted
# from A0 and thumb first. The right hand rests on C5 to G5 and the left on G3 to C3.
HANDS = {"R": ((-152, 300, 771), -4, -2, (30, 31, 32, 33, 34)), "L": ((176, 300, 771), -4, -2, (20, 19, 18, 17, 16))}
CURVED = {"T": (24, 0, -58, -4, 6), "I": (8, 0, 42, 28), "M": (2, 0, 47, 27), "R": (-4, 0, 45, 24), "P": (-12, 0, 34, 16)}
NATURAL, TOUCH = 23.56, 106  # the width of a natural, and how far out the middle finger lands on it
ASIDE = {"M": 3, "R": -3}  # clear of the sharps beside them
FEET = {"R": ((-104, 118), -25, 4), "L": ((112, 272), 0, 10)}  # ankle, pitch, turn out


def basis(along, across):
    along = unit(along)
    across = unit(across - along * (across @ along))
    return np.stack([along, across, np.cross(along, across)], 1)


def swung(rest, posed):
    """The rotation that carries one pair of directions onto another."""
    return basis(*posed) @ basis(*rest).T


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
        tread = turn("z", s * outward) @ turn("x", pitch)
        at = np.array([*at, -(surface_of(f"Foot.{side}") @ tread.T)[:, 2].min()])  # standing on the floor
        middle, hinge = reach(root, (hip, knee, ankle), at, np.array([s * .12, -1, 1.]))
        hinge = hinge * np.sign(hinge[0])
        out[f"hip.{side}"] = frame(swung((knee - hip, lateral), (middle - root, hinge)), root)
        out[f"knee.{side}"] = frame(swung((ankle - knee, lateral), (at - middle, hinge)), middle)
        out[f"ankle.{side}"] = frame(tread, at)

        root = (out["chest"] @ np.linalg.inv(JOINTS["chest"][1]) @ [*shoulder, 1])[:3]
        hand, fingers, _ = on_keys(side, tips)
        at = hand[:3, 3] * mirror * (-1, 1, 1)
        middle, hinge = reach(root, (shoulder, elbow, wrist), at, np.array([s * .25, 1, -1.]))
        hinge = hinge * np.sign(hinge[0])
        out[f"shoulder.{side}"] = frame(swung((elbow - shoulder, lateral), (middle - root, hinge)), root)
        out[f"elbow.{side}"] = frame(swung((wrist - elbow, lateral), (at - middle, hinge)), middle)
        # The outer side of the wrist turns up, with the back of the hand.
        out[f"twist.{side}"] = frame(swung((wrist - elbow, lateral * s), (at - middle, UP)), middle)
        out.update(hand_pose(side, hand, fingers))
    return out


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


def ledge(ball, centre, rim, pole):
    """Where a ball stands level with the points of a rim around it."""
    pole = np.array(pole, float)
    axis = centre + np.multiply.outer((rim - centre) @ pole, pole)
    return cast(ball, axis, rim - axis)


def swing(d, pole, share):
    """Turn directions part of the way to a pole."""
    pole = unit(np.array(pole, float))
    c = np.clip(d @ pole, -1, 1)
    side, a = unit(d - c[:, None] * pole), (np.arccos(c) * (1 - share))[:, None]
    return pole * np.cos(a) + side * np.sin(a)


# --- Cages -------------------------------------------------------------------------------------------------------------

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

    def ball(self, solid, centre, ring, pole, loops, corner):
        """The ball a piece turns on. A level ledge runs in to it from the crisp edge."""
        self.dome(solid, centre, self.tube([ledge(solid, centre, self.p[ring], pole)], ring, True), pole, loops, corner)

    def socket(self, solid, centre, ring, gap=1.4, deep=.3, rise=0):
        """The inside of a crisp edge, which fits over the next piece's ball."""
        def hollow(*p): return solid(*p) - gap
        lip = ledge(hollow, centre, self.p[ring] + rise, UP)
        self.tube([lip, cast(hollow, centre, swing(unit(lip - centre), UP, deep))], ring, True)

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
    """Give all quads one winding, facing out of the solid."""
    q, owners = [list(f) for f in q], {}
    for i, f in enumerate(q):
        for a, b in zip(f, f[1:] + f[:1]):
            owners.setdefault((min(a, b), max(a, b)), []).append(i)
    seen = np.zeros(len(q), bool)
    for first in range(len(q)):
        stack = [] if seen[first] else [first]
        seen[first] = True
        while stack:
            i = stack.pop()
            f = q[i]
            for a, b in list(zip(f, f[1:] + f[:1])):
                for j in owners[min(a, b), max(a, b)]:
                    if not seen[j]:
                        g = q[j]
                        if (a, b) in zip(g, g[1:] + g[:1]):
                            g.reverse()
                        seen[j] = True
                        stack.append(j)
    q = np.array(q)
    c = p[q]
    near = np.abs(solid(*c.mean(1).T)) < 2
    facing = (np.cross(c[:, 2] - c[:, 0], c[:, 3] - c[:, 1]) * slope(solid, c.mean(1))).sum(1)
    return q if np.median(np.sign(facing[near])) > 0 else q[:, ::-1]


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

def waist_cage():
    c, a = Cage(), around(28)
    low = level(waist, trunk.axis, a, lambda *p: above(waist_seam, *p) - .8, Z(394), Z(364))
    high = level(waist, trunk.axis, a, lambda *p: above(chest_hem, *p) - 9*K, Z(345), Z(290))
    n, w = edge(low, waist, (0, 0, 2000))
    rim = c.tube([low])
    c.tube(between(waist, trunk.axis, a, low, high, np.arange(1, 6) / 5), rim)
    c.tube([low - n * 7, low - n * 7 - w * 14], rim, True)
    return c, waist


def hip_rim(gap):
    """The edge around the hip, halfway between the trunk's skin and the leg's so that both run into it flush."""
    a, strip = around(16), [13, 12, 11]
    loop = level(lambda *p: (trunk(*p) + leg(*p)) / 2, leg.axis, a, above_of(hip_seam, gap), Z(480), Z(412))
    loop[strip] = level(leg, leg.axis, a[strip], above_of(hip_seam, gap), Z(480), Z(440))
    return loop


def pelvis_cage():
    c, a, rows = Cage(), around(28), 5
    top = level(trunk, trunk.axis, a, lambda *p: above(waist_seam, *p) + .8, Z(394), Z(364))
    n, w = edge(top, trunk, (0, 0, 0))
    # The leg opening has 16 points: 12 spans around the hip and 4 along the strip between the legs.
    strip = [13, 12, 11]
    loop = hip_rim(-1.1)
    loop[strip] -= 2.4, 0, 2.5

    grid = np.zeros((rows + 1, 28), int)
    grid[0] = c.add(top)
    c.tube([top - n * 3, top - n * 3 + w * 14], grid[0], True)
    ends = np.zeros((28, 3))
    for j in range(1, 14):
        ends[j], ends[28 - j] = loop[(j + 13) % 16], loop[(j + 13) % 16] * (-1, 1, 1)
    for j, i in ((0, 14), (14, 10)):
        ends[j] = 0, loop[i, 1] * .7 + cast(trunk, (0, HIP[1], loop[i, 2]), flat(a[[j]]))[0, 1] * .3, loop[i, 2]
    where = lambda p: np.unwrap(np.arctan2(p[:, 0], -(p[:, 1] - trunk.axis(p[:, 2])[:, 1])))
    A, B = where(top), where(ends)
    for r in range(1, rows):
        t = r / rows
        z = top[:, 2] + (ends[:, 2] - top[:, 2]) * t
        grid[r] = c.add(cast(trunk, trunk.axis(z), flat(np.degrees(A + (B - A) * t))))
    grid[rows] = c.add(ends)
    c.patch(np.c_[grid, grid[:, :1]])
    middle = c.add(loop[strip] * (0, 1, 1) - (0, 0, 1.2))
    sides, hollow, rise = [], np.array([HIP_MIDDLE[0], *HIP[1:]]), np.zeros((16, 3))
    rise[strip, 2] = 9
    for s in (1, -1):
        inner = c.add(loop[strip] * (s, 1, 1))
        opening = np.zeros(16, int)
        opening[strip] = inner
        for j in range(1, 14):
            opening[(j + 13) % 16] = grid[rows, j if s > 0 else 28 - j]
        sides.append([opening[14], *inner, opening[10]])
        c.socket(lambda x, y, z: hip_dome(np.abs(x), y, z), hollow * (s, 1, 1), opening, 0, rise=rise)
    c.patch(np.array([sides[0], [grid[rows, 0], *middle, grid[rows, 14]], sides[1]]))
    c.relax(grid[1:rows].ravel(), trunk)
    c.relax([*grid[rows, [0, 14]], *grid[rows - 1, [27, 0, 1, 13, 14, 15]]], rounds=1)
    return c, trunk


def flank(p):
    """The chest's side beside some points."""
    return cast(chest, p * (0, 1, 1), np.tile([1., 0, 0], (len(p), 1)))


def armpit(degrees):
    """Where the arm meets the chest: 0 in front, 90 on top, 180 behind."""
    a, x = np.radians(degrees), np.full(len(degrees), 62 * K)
    for _ in range(6):
        p = cast(upper_arm, np.stack([x + 1.7, 0*x + Y(1153.6), 0*x + Z(243)], 1), np.stack([0*a, -np.cos(a), np.sin(a)], 1))
        x = flank(p)[:, 0]
    return np.c_[x, p[:, 1:]]


def chest_cage():
    """A tube from the hem to the collar with a flat facet let into each side for the arm."""
    c, a, rows, low, high = Cage(), around(28), 13, 5, 9
    hem = level(chest, ribs.axis, a, lambda *p: above(chest_hem, *p), Z(350), Z(300))
    collar = level(lambda *p: nape(*p) - .2, nape.axis, a, above_of(collar_seam, 0), Z(226), Z(180))
    facet = armpit(around(16, -45))
    n, w = edge(facet, chest, 2 * facet - facet.mean(0))
    F = onto(chest, facet + w * 12)

    # The facet's edge sits in the grid: up its front, back over its top, down behind and forward below.
    square = [(low + i, 5) for i in range(4)] + [(high, 5 + i) for i in range(4)] + [(high - i, 9) for i in range(4)] + [(low, 9 - i) for i in range(4)]
    P, pinned = np.zeros((rows + 1, 28, 3)), np.zeros((rows + 1, 28), bool)
    P[0], P[rows], pinned[[0, rows]] = hem, collar, True
    for (r, j), p in zip(square, F):
        P[r, j], P[r, 28 - j], pinned[r, j], pinned[r, 28 - j] = p, p * (-1, 1, 1), True, True
    hole = np.zeros_like(pinned)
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
    P[free] = cast(chest, heart, P[free] - heart)
    ids = np.full(P.shape[:2], -1)
    ids[~hole] = c.add(P[~hole])
    ring = np.c_[ids, ids[:, :1]]
    for r, j in np.ndindex(rows, 28):
        q = ring[r, j], ring[r, j + 1], ring[r + 1, j + 1], ring[r + 1, j]
        if min(q) >= 0 and not (low <= r < high and (5 <= j < 9 or 19 <= j < 23)):
            c.q.append(q)
    c.relax(ids[free], chest)
    # Underneath, the chest closes in to the waist. The collar turns down along the neck.
    lip = cast(lambda *p: waist(*p) - 1.5, trunk.axis(hem[:, 2]), (hem - trunk.axis(hem[:, 2])) * (1, 1, 0))
    c.tube([lip, onto(lambda *p: waist(*p) - 1.5, lip + UP * 12)], ids[0], True)
    c.tube([onto(lambda *p: nape(*p) - .6, collar - UP * 10)], ids[rows], True)
    for s in (1, -1):
        rim = c.tube([facet * (s, 1, 1)], np.array([ids[r, j if s > 0 else 28 - j] for r, j in square]))
        c.crisp += zip(rim, np.roll(rim, -1))
        c.cap(rim, lambda p: flank(p) * (s, 1, 1), 0)
    return c, chest


def neck_cage():
    c, a = Cage(), around(16)
    top = level(nape, nape.axis, a, lambda *p: above(jaw_seam, *p) + .5, Z(190), Z(145))
    low, collar = (level(nape, nape.axis, a, above_of(collar_seam, d), Z(240), Z(180)) for d in (14, 0))
    # Where the head overhangs the neck, the neck runs on up into it and leaves no gap. Behind, their skins meet.
    room = np.linalg.norm(cast(skull, nape.axis(top[:, 2]), flat(a)) - top, axis=1)
    lift = 5 * sstep((room - 5.3) / 3)
    top = cast(nape, nape.axis(top[:, 2] + lift), flat(a))
    rim = c.tube([low, collar, *between(nape, nape.axis, a, collar, top, np.arange(1, 5) / 5), top])
    ledge = cast(lambda *p: nape(*p) + 6.5, nape.axis(top[:, 2]), top - nape.axis(top[:, 2]))
    ledge[:, 2] = jaw_seam(*ledge[:, :2].T) - .5 + lift
    c.dome(neck_ball, np.array(NECK_BALL), c.tube([ledge], rim, True), UP, 2, 2)
    return c, nape


def head_cage():
    c, a, centre = Cage(), around(24), np.array([0, Y(1134), Z(133)])
    lo, hi = np.full(24, -89.), np.full(24, 10.)
    for _ in range(26):
        e = np.radians((lo + hi) / 2)[:, None]
        rim = cast(skull, centre, flat(a) * np.cos(e) + UP * np.sin(e))
        past = above(jaw_seam, *rim.T) > .5
        lo, hi = np.where(past, lo, np.degrees(e[:, 0])), np.where(past, np.degrees(e[:, 0]), hi)
    n, w = edge(rim, skull, (0, 0, 2000))
    under = lambda p: np.c_[p[:, :2], jaw_seam(p[:, 0], p[:, 1]) + .6]
    axis = nape.axis(rim[:, 2])
    inwards = unit((axis - rim) * (1, 1, 0))

    def beside(height, clear):
        """Points this far off the neck and this high over the underside of the jaw."""
        lo, hi = np.full(24, 3.), np.linalg.norm((axis - rim)[:, :2], axis=1)
        for _ in range(20):
            t = (lo + hi) / 2
            past = nape(*(under(rim + inwards * t[:, None]) + UP * height).T) < clear
            lo, hi = np.where(past, lo, t), np.where(past, t, hi)
        return under(rim + inwards * lo[:, None]) + UP * height, lo[:, None]
    # Two soft loops round the edge of the jaw. Its underside runs in to one crisp loop at the neck.
    lip, gap = beside(0, .7)
    near = np.minimum(gap * .3, 6)
    mouth = c.tube([beside(9, .9)[0], lip])
    c.crisp += zip(mouth, np.roll(mouth, -1))
    ring = c.tube([under(rim + inwards * near), onto(skull, rim + w * near)], mouth)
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


def upper_arm_cage():
    """The loops start flat against the chest and turn over the shoulder into the arm."""
    c, a = Cage(), around(12)
    low = level(arm, arm.axis, a, above_of(UPPER_SEAM, -.8), Z(368), Z(338))
    facet = armpit(a) + (1.7, 0, 0)
    loops, start, end = [], np.array([64*K, Y(1153.6), Z(243)]), arm.axis(np.array(Z(292.)))
    for s in (.2, .4, .6, .8, 1):
        t = np.radians(90 * s)
        loops.append(sweep(upper_arm, start + (end - start) * s, (0, -1, 0), (np.sin(t), 0, np.cos(t)), a))
    first = c.tube([facet])
    c.crisp += zip(first, np.roll(first, -1))
    c.cap(first, lambda p: flank(p) + (1.7, 0, 0), 1)
    rim = c.tube([*loops, *between(arm, arm.axis, a, loops[-1], low, (.36, .66, .87)), low], first)
    c.socket(elbow, np.array(ELBOW), rim, 1)
    return c, upper_arm


def forearm_cage():
    c, a = Cage(), around(12)
    low = level(forearm, arm.axis, a, above_of(wrist_seam, 0), Z(484), Z(462))
    top = level(forearm, arm.axis, a, above_of(LOWER_SEAM, .8), Z(368), Z(345))
    first = c.tube([low])
    c.socket(wrist, np.array(WRIST), first, 1.2)
    c.ball(elbow, np.array(ELBOW), c.tube([*between(forearm, arm.axis, a, low, top, (.17, .34, .5, .66, .79, .89, .955)), top], first), UP, 3, 1)
    return c, forearm


def above_of(seam, gap): return lambda *p: above(seam, *p) + gap


def thigh_cage():
    c, a = Cage(), around(16)
    low = level(leg, leg.axis, a, above_of(KNEE_SEAM, -1), Z(650), Z(605))
    top = hip_rim(1.1)
    top[[13, 12, 11], 2] += 1.4  # between the legs it reaches up beside the pelvis
    first = c.tube([low])
    c.socket(knee, np.array(KNEE_BALL), first)
    rim = c.tube([*between(leg, leg.axis, a, low, top, (.045, .11, .21, .34, .48, .61, .74, .87)), top], first)
    c.ball(thigh_ball, np.array([HIP_MIDDLE[0], *HIP[1:]]), rim, UP, 3, 2)
    return c, leg


def shin_cage():
    c, a = Cage(), around(16)
    low = level(leg, leg.axis, a, above_of(ANKLE_SEAM, -1), Z(845), Z(812))
    top = level(leg, leg.axis, a, above_of(KNEE_SEAM, 1), Z(650), Z(612))
    first = c.tube([low])
    c.socket(ankle, np.array(ANKLE), first)
    c.ball(knee, np.array(KNEE_BALL), c.tube([*between(leg, leg.axis, a, low, top, (.17, .34, .5, .65, .79, .87, .92, .963)), top], first), UP, 2, 2)
    return c, leg


def foot_cage():
    """The loops run down from the ankle, turn around the heel and go on to the toes."""
    c, a = Cage(), around(16)
    axis = lambda z: np.stack([np.full(np.shape(z), ANKLE[0]), np.full(np.shape(z), ANKLE[1]), z], -1)
    top = level(sole, axis, a, above_of(ANKLE_SEAM, 1), Z(845), Z(812))
    loops = []
    for i, (y0, z0, y1, z1) in enumerate(((1129.8, 830.4, 1168.5, 848), (1127.2, 835.6, 1172, 864), (1122.8, 839.6, 1170, 877), (1118.4, 843.6, 1156, 880.3),
                                          (1114, 847.6, 1136, 878), (1110, 851.3, 1115, 878.5))):  # columns and rows of the side view
        x = ANKLE[0] + (FOOT_MIDDLE((y0 + y1) / 2) * K - ANKLE[0]) * (i + 1) / 6
        loops.append(sweep(sole, (x, Y((y0 + y1) / 2), Z((z0 + z1) / 2)), unit(np.array([0, Y(y0) - Y(y1), Z(z0) - Z(z1)])), (1, 0, 0), a))
    for y in (1101, 1091, 1082, 1075):
        h = float(Z(FOOT_TOP(y))) * .48
        loops.append(sweep(sole, (FOOT_MIDDLE(y) * K, Y(y), h), (0, 0, h), (FOOT_WIDTH(y) * K, 0, 0), a))
    rim = c.tube([top])
    last = c.tube(loops, rim)
    toe = np.array([FOOT_MIDDLE(1090) * K, Y(1090), 14.])
    c.cap(last, lambda p: cast(sole, toe, p - toe), 2)
    c.ball(ankle, np.array(ANKLE), rim, UP, 2, 2)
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
    # The last ring takes the forearm's outline, a little inside its edge.
    R = np.diag([-1, 1, 1]) @ hanging_wrist()[:3, :3]  # from the right hand to the left forearm
    d = wrist @ R.T
    rim = level(lambda *p: forearm(*p) + .5, arm.axis, np.degrees(np.arctan2(d[:, 0], -d[:, 1])), above_of(wrist_seam, .5), Z(484), Z(462))
    rim = (rim - WRIST) @ R
    rings.append(rim)

    T, B = c.add(top), c.add(low)
    M = np.full(9, -1)
    M[::2] = c.add(mid[::2])
    first = np.concatenate([T, M[8:], B[::-1], M[:1]])
    ids = [first, *(c.add(r) for r in rings)]
    thumb_rows = 4, 5
    lost = ids[thumb_rows[1]][10]  # the middle of the square the thumb grows from
    for r in range(len(ids) - 1):
        for i in range(20):
            if not (r in thumb_rows and i in (9, 10)):
                j = (i + 1) % 20
                c.q.append((ids[r][i], ids[r][j], ids[r + 1][j], ids[r + 1][i]))
    free = [i for i in np.concatenate([*ids[1:-1], T, B, M[M >= 0]]) if i != lost]
    c.ball(wrist_ball, np.zeros(3), ids[-1], (-1, 0, 0), 1, 1)
    for k, i in order.items():
        J, L = BUILT[k + "1"], PHALANX[k][0]
        loop = np.array([T[i+1], T[i+2], M[i+2], B[i+2], B[i+1], B[i], M[i], T[i]])
        if k == "P":
            J2, L2 = BUILT["P2"], PHALANX["P"][1]
            loops = [bone(J, x, 25, eight, palm) for x in (26, L - 6)] + [bone(J2, x, 25, eight, palm) for x in (0, 8)]
            end = J2, slant(L2, CUTS[1]), SECOND * SIZE[k]
            loops.append(bone(J2, end[1], 25, eight, lambda *p: little_middle(*local(BUILT["P2"], *p))))
        else:
            end = J, slant(L, CUTS[0]), FIRST * SIZE[k]
            loops = [bone(J, x, 25, eight, palm) for x in (28, 37)] + [bone(J, end[1], 25, eight, lambda *p, k=k: first_phalanx(k, *local(BUILT[k + "1"], *p)))]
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
# What the sheet draws on the skin and not in the outline: the bands of the neck, the kneecaps, the nails
# and a small round on every seam. The map holds only the way each one turns the light. The cages stay as they are.

SIZE_OF_MAP = 2048


def bump(t): return np.exp(-t * t)


def beside(path, p):
    """Distance to a line through some points, and how far along it the nearest one lies, from 0 to 1."""
    a, d = path[:-1], np.diff(path, axis=0)
    best, share = np.full(len(p), np.inf), np.zeros(len(p))
    for i in range(len(a)):
        t = np.clip((p - a[i]) @ d[i] / (d[i] @ d[i]), 0, 1)
        r = np.linalg.norm(p - a[i] - t[:, None] * d[i], axis=1)
        nearer = r < best
        best, share = np.where(nearer, r, best), np.where(nearer, (i + t) / len(a), share)
    return best, share


def climb(height, e=.04):
    """The uphill slope of a height over the skin."""
    return lambda p: np.stack([(height(p + d) - height(p - d)) / (2 * e) for d in np.eye(3) * e], 1)


def one_side(p): return np.abs(p) * (1, 0, 0) + p * (0, 1, 1)


NECK_BAND = par({158:92,164:80,170:70,178:59,186:48,194:38,202:29,210:22,216:18})  # degrees from the front, by row


def neck_bands(p):
    """The two muscles from under the ears to the throat, firmer on the throat side."""
    row, q = np.linspace(158, 216, 25), one_side(p)
    line = cast(nape, nape.axis(Z(row)), flat(NECK_BAND(row)))
    r, share = beside(line, q)
    c = q - nape.axis(q[:, 2])
    outer = np.degrees(np.arctan2(c[:, 0], -c[:, 1])) > NECK_BAND(SOLE - q[:, 2] / K)
    return sstep((share - .05) / .4) * 1.7 * np.exp(-(r / np.where(outer, 13, 7))**2)


def kneecap(p):
    """A smooth shield under the seam. Below it the skin turns down, in a wedge that dies out on the shin."""
    side, row = (p[:, 0] - leg_middle(p[:, 2])) / K, SOLE - p[:, 2] / K
    u = np.abs(side)
    cap, foot = 644.5 - 17 * (u / 13)**2.4, 667 - 34 * (u / 15)**1.5
    steep = 1 / np.sqrt(1 + (3 * (u / 13)**1.4)**2)  # rows to distance across the curves
    wedge = sstep((row - cap) * steep / 3.2 + .5) * (1 - sstep((row - foot) * steep / (2.6 + 7 * bump(u / 6)) + .8)) * (p[:, 1] < Y(1134))
    uphill = unit(np.stack([-.09 * side, 0 * u, 0 * u + 1], 1))
    return .3 * wedge[:, None] * uphill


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


TIPS = {f"{FINGERS[k].title()}Tip": k for k in FINGERS if k != "T"}
DETAIL = {"Neck": climb(neck_bands), "Shin": kneecap, "Thumb": climb(thumbnail), **{name: climb(nail_of(k)) for name, k in TIPS.items()}}
CLOSER = {"Neck": 1.4, "Shin": 1.2, "Thumb": 8, **{name: 9 for name in TIPS}}  # how much finer the side with the detail is


def on_hand(name): return any(name == piece[0] for piece in HAND)


def charts(name, p, q, crisp, solid):
    """Which flat piece of the map every quad belongs to, which skin it is part of, or -1 where it is hidden, and how fine
    the map is there. Creases part the skins, and the sides part the pieces."""
    crisp = {tuple(sorted(map(int, e))) for e in crisp}
    c = p[q]
    n = unit(np.cross(c[:, 2] - c[:, 0], c[:, 3] - c[:, 1]))
    front = n @ TIP[:3, 2] > 0 if name == "Thumb" else n[:, 0] > 0 if name == "Foot" else n[:, 2] > 0 if on_hand(name) else n[:, 1] < 0
    side = front.astype(int)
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
    whole, far = spread(lambda a, b: True), np.abs(solid(*c.mean(1).T))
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
    """The tangent normals of one object per piece, on one map."""
    out, known = np.zeros((size, size, 3)), np.zeros((size, size), bool)
    graph = bpy.context.evaluated_depsgraph_get()
    for name, joint, ob, origin, skins in objects:
        rig = ob.modifiers.get("Rig")
        if rig:
            rig.show_viewport = False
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
        seen, m = skin[t] >= 0, n.copy()
        if name in DETAIL:
            slant = DETAIL[name](unfit(name, joint, at(P[corner])[seen]))
            m[seen] = unit(m[seen] - slant + (slant * m[seen]).sum(1, keepdims=True) * m[seen])
        # Every seam gets a small round: close to the edge of its skin the normals lean out over it.
        width = 1. if on_hand(name) else 2.2
        for k in np.unique(skins[skins >= 0]):
            outer = np.zeros(len(P), bool)
            outer[corner[tri[skin == k]]] = True
            rim, mine = P[ends[sharp & outer[ends].all(1)]], np.flatnonzero(skin[t] == k)
            q, best, lean = at(P[corner])[mine], np.full(len(mine), 1e3), np.zeros((len(mine), 3))
            for a, b in rim:
                i = np.flatnonzero((np.abs(q - (a + b) / 2) < np.abs(a - b) / 2 + width).all(1))
                r = a + np.clip((q[i] - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)[:, None] * (b - a) - q[i]
                far, over = np.linalg.norm(r, axis=1), np.cross(b - a, n[mine[i]])
                nearer = far < best[i]
                best[i], lean[i] = np.where(nearer, far, best[i]), np.where(nearer[:, None], over * np.sign((over * r).sum(1, keepdims=True)), lean[i])
            close = best < width
            turned = np.radians(62) * (1 - best[close] / width)[:, None]**1.4
            m[mine[close]] = unit(m[mine[close]] * np.cos(turned) + unit(lean[close] + 1e-9) * np.sin(turned))
        out[y, x], known[y, x] = np.stack([(m * tangent).sum(1), (m * side).sum(1), (m * n).sum(1)], 1), True
        ob.evaluated_get(graph).to_mesh_clear()
        if rig:
            rig.show_viewport = True
    full = known.mean()
    for _ in range(6):  # past the edge of every chart, so that filtering never reads the background
        total, near = np.zeros_like(out), np.zeros((size, size))
        for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
            total += np.roll(np.where(known[..., None], out, 0), step, axis)
            near += np.roll(known, step, axis)
        grow = ~known & (near > 0)
        out[grow], known = total[grow], known | grow
    out[~known] = 0, 0, 1
    return unit(out), full


def texture(normals):
    """Pack the map with the .blend and beside it, and put it on the porcelain."""
    size = len(normals)
    old = bpy.data.images.get("PianistNormal")
    if old:
        bpy.data.images.remove(old)
    image = bpy.data.images.new("PianistNormal", size, size, alpha=False)
    image.colorspace_settings.name = "Non-Color"
    pixels = np.ones((size, size, 4), np.float32)
    pixels[..., :3] = np.round((normals * .5 + .5) * 255) / 255
    image.pixels.foreach_set(pixels.ravel())
    image.filepath_raw, image.file_format = str(WORK / "PianistNormal.png"), "PNG"
    image.save()
    nodes, links = (getattr(bpy.data.materials["Porcelain"].node_tree, k) for k in ("nodes", "links"))
    for kind in ("ShaderNodeTexImage", "ShaderNodeNormalMap"):
        for node in [n for n in nodes if n.bl_idname == kind]:
            nodes.remove(node)
    picture, normal = nodes.new("ShaderNodeTexImage"), nodes.new("ShaderNodeNormalMap")
    picture.image, normal.uv_map = image, "Map"
    picture.location, normal.location = (-640, -200), (-300, -200)
    links.new(picture.outputs["Color"], normal.inputs["Color"])
    links.new(normal.outputs["Normal"], nodes["Principled BSDF"].inputs["Normal"])


# --- The figure --------------------------------------------------------------------------------------------------------

# name, cage, the bone that carries it
BODY = (("Pelvis", pelvis_cage, "pelvis"), ("Waist", waist_cage, "waist"), ("Chest", chest_cage, "chest"), ("Neck", neck_cage, "neck"),
        ("Head", head_cage, "head"), ("UpperArm", upper_arm_cage, "shoulder"), ("Forearm", forearm_cage, "elbow"),
        ("Thigh", thigh_cage, "hip"), ("Shin", shin_cage, "knee"), ("Foot", foot_cage, "ankle"))
HAND = (("Palm", palm_cage, "hand"), *((f"{FINGERS[k].title()}Middle", lambda k=k: middle_cage(k), k + "2") for k in "IMR"),
        *((f"{FINGERS[k].title()}Tip", lambda k=k: tip_cage(k), k + "3") for k in FINGERS), ("Thumb", thumb_cage, "T2"))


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
    mesh.materials.append(bpy.data.materials["Porcelain"])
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


def build():
    """The figure at the piano, in a collection of its own. Anything already in that collection is replaced.

    `pose(standing())` puts him back on his feet.
    """
    group = bpy.data.collections.get("Pianist")
    if group:
        for ob in list(group.objects):
            data = ob.data
            bpy.data.objects.remove(ob)
            (bpy.data.armatures if isinstance(data, bpy.types.Armature) else bpy.data.meshes).remove(data)
    else:
        group = bpy.data.collections.new("Pianist")
        bpy.context.scene.collection.children.link(group)
    if "Porcelain" not in bpy.data.materials:
        shader = bpy.data.materials.new("Porcelain")
        shader.use_nodes = True
        surface = shader.node_tree.nodes["Principled BSDF"]
        surface.inputs["Base Color"].default_value, surface.inputs["Roughness"].default_value = (*PORCELAIN, 1), .42
    armature()
    pieces, baked = [], []
    for name, make, _ in BODY + HAND:
        c, solid = make()
        q = outward(c.p, c.q, solid)
        pieces.append((name, cage(c.p, q, c.crisp), q, c.crisp, solid, c.p))
    maps = unwrap([piece[:5] for piece in pieces])
    for (name, make, joint), (_, p, q, crisp, _, given), (uv, skins) in zip(BODY + HAND, pieces, maps):
        p = fit(name, joint, p)
        if joint in SPINE:
            sides = {"": None}
        else:
            sides = {".L": (-1, 1, 1), ".R": None} if (name, make, joint) in HAND else {".L": None, ".R": (-1, 1, 1)}
        for side, mirror in sides.items():
            if (name, make, joint) in HAND:
                bone, mirror = f"{named(joint)}{side}", mirror and (1, -1, 1)
            else:
                bone = joint + side
            ob = put(name + side, p, q, crisp, uv, bone, mirror)
            if not mirror:
                baked.append((name, joint, ob, 0 if is_hand(bone) else JOINTS[bone][1][:3, 3], skins))
            if name in BENDS:
                skin(ob, BENDS[name](given), side[1:])
            else:
                carry(ob, bone)
            smooth(ob)
    normals, full = bake(baked)
    texture(normals)
    pose(seated())
    return full


if __name__ == "__main__":
    if bpy.app.background:
        bpy.ops.wm.read_factory_settings(use_empty=True)
    build()
    if bpy.app.background:
        target = Path(sys.argv[sys.argv.index("--") + 1]) if "--" in sys.argv else WORK / "Pianist.blend"
        target.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(target.resolve()))
