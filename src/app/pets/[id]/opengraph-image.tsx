import { ImageResponse } from 'next/og';

export const runtime = 'edge';
export const alt = 'A pet on Beacon';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function Image(){return new ImageResponse(<div style={{display:'flex',width:'100%',height:'100%',alignItems:'center',justifyContent:'center',background:'#123f35',color:'#fff9ed',fontSize:58}}>Beacon · Community pet report</div>,size)}
