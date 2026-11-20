import markA from '../../assets/marks/a.png'
import markB from '../../assets/marks/b.png'
import markC from '../../assets/marks/c.png'
import markD from '../../assets/marks/d.png'
import star from '../../assets/marks/star.png'

const MARKS = { a: markA, b: markB, c: markC, d: markD }

export type MarkName = keyof typeof MARKS

export function Mark({ name }: { name: MarkName }) {
  return <img className="mark" src={MARKS[name]} alt="" />
}

export function MemberIcon() {
  return <img className="member-icon" src={star} alt="" />
}
