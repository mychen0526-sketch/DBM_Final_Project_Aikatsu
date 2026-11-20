import art11 from '../../assets/banner-icons/11.png'
import art12 from '../../assets/banner-icons/12.png'
import art13 from '../../assets/banner-icons/13.png'
import art14 from '../../assets/banner-icons/14.png'
import art15 from '../../assets/banner-icons/15.png'
import art16 from '../../assets/banner-icons/16.png'

const ARTS = [art11, art12, art13, art14, art15, art16]

export function BannerArt({ index }: { index: number }) {
  return <img src={ARTS[index % ARTS.length]} alt="" />
}
