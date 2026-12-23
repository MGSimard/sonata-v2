// The moving bodies of one note's action, in native millimetres, for the instrument's instance transforms.
import {headScale,rankWidth} from './shift.mjs'
import {W,R,K,H,shank,keyLimit,linkage,turn,around,sub} from './linkage.mjs'
import {keyMotion} from '../instrument/register.mjs'
import {Matrix4,Quaternion,Vector3} from '../../../src/graphics/space.ts'

const up=new Vector3(0,1,0)
const at=([x,y],q)=>new Matrix4().makeRotationZ(q).setPosition(x,y,0)
/** A spring's free arm between two bearings, stretched from one long. */
function arm(p,q) {
  const a=new Vector3(...p),b=new Vector3(...q),dir=b.clone().sub(a),length=dir.length()
  return new Matrix4().compose(a.lerp(b,.5),new Quaternion().setFromUnitVectors(up,dir.normalize()),new Vector3(1,length,1))
}

/** Each body by name, for one state of the note. `headWidth` narrows the hammer's felt. */
export function companion(midi,state,headWidth) {
  const l=linkage(state)
  // Seat the capstan at rest and the catcher at full dip. Both follow
  // the same rigid key around its local balance pin throughout travel.
  const {local,angle}=keyMotion(midi-21),q=angle*state.key
  const hammer=at(H,l.hammer)
  // The full rank compresses lateral spacing of the wippens. Cancel
  // that scale at the hammer, whose working width must stay in mm.
  const head=new Matrix4().makeScale(headWidth,1,headScale(midi)/rankWidth).setPosition(shank,0,0).premultiply(hammer)
  return {
    key:at(around(K,local,q),q), wippen:at(W,l.w), balancier:at(l.repPin,l.rep), jack:at(l.jackPin,l.jack), hammer, head,
    'spring A':arm([...around([342.5,84.76],W,l.w),3.92],[...turn([1.4,13.7],l.jack,l.jackPin),1.94]),
    'spring B':arm([...around([375.48,98.6],W,l.w),-3.14],[...turn(sub([356.99,113.6],R),l.rep,l.repPin),-1.84]),
    'check wire and catcher':at(around(K,local,q-angle),keyLimit+q-angle),
  }
}
