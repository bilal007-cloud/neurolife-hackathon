import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName =
  | 'home' | 'chart' | 'settings' | 'upload' | 'camera' | 'file' | 'image' | 'chevronRight' | 'chevronLeft'
  | 'alert' | 'check' | 'info' | 'brain' | 'sparkle' | 'globe' | 'trash' | 'share' | 'printer' | 'book'
  | 'arrowUp' | 'arrowDown' | 'arrowRight' | 'shield' | 'lock' | 'message' | 'clipboard' | 'x' | 'flask'
  | 'heart' | 'drop' | 'user' | 'server' | 'search' | 'send' | 'link' | 'mail' | 'key' | 'download' | 'logout'
  | 'eye' | 'phone' | 'monitor' | 'mic' | 'activity' | 'users' | 'target' | 'wifi' | 'cube' | 'stethoscope' | 'twin'
  | 'play' | 'plus' | 'minus' | 'pill' | 'clock' | 'bell' | 'wind' | 'flame' | 'moon' | 'refresh' | 'bed' | 'steps'
  | 'sun' | 'thermo' | 'speaker' | 'door' | 'grid' | 'stop';

type Props = { name: IconName; size?: number; color?: string; strokeWidth?: number };

/** A small hand-drawn stroke icon set (24x24 grid) so the app needs no icon-font dependency. */
export function Icon({ name, size = 22, color = '#0B1220', strokeWidth = 1.9 }: Props) {
  const p = { stroke: color, strokeWidth, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const body = (() => {
    switch (name) {
      case 'home': return <><Path {...p} d="M3 10.5 12 3l9 7.5" /><Path {...p} d="M5 9.5V20h5v-6h4v6h5V9.5" /></>;
      case 'chart': return <><Path {...p} d="M3 3v18h18" /><Path {...p} d="m7 15 4-5 3.5 3L20 6" /></>;
      case 'settings': return <><Circle {...p} cx={12} cy={12} r={3} /><Path {...p} d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>;
      case 'upload': return <><Path {...p} d="M12 15V3" /><Path {...p} d="m7 8 5-5 5 5" /><Path {...p} d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" /></>;
      case 'camera': return <><Path {...p} d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><Circle {...p} cx={12} cy={13.5} r={3.5} /></>;
      case 'file': return <><Path {...p} d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><Path {...p} d="M14 3v5h5M9 13h6M9 17h4" /></>;
      case 'image': return <><Rect {...p} x={3} y={4} width={18} height={16} rx={2.5} /><Circle {...p} cx={9} cy={10} r={1.6} /><Path {...p} d="m21 16-5-5-9 9" /></>;
      case 'chevronRight': return <Path {...p} d="m9 6 6 6-6 6" />;
      case 'chevronLeft': return <Path {...p} d="m15 6-6 6 6 6" />;
      case 'arrowRight': return <><Path {...p} d="M5 12h14" /><Path {...p} d="m13 6 6 6-6 6" /></>;
      case 'alert': return <><Path {...p} d="M10.3 4.2 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z" /><Path {...p} d="M12 9.5v4M12 17h.01" /></>;
      case 'check': return <Path {...p} d="m5 12.5 4.5 4.5L19 7.5" />;
      case 'info': return <><Circle {...p} cx={12} cy={12} r={9} /><Path {...p} d="M12 11v5M12 8h.01" /></>;
      case 'brain': return <><Path {...p} d="M9.5 3.5A3 3 0 0 0 6.6 6 3 3 0 0 0 4 9.5a3 3 0 0 0 .6 1.8A3.2 3.2 0 0 0 4 13.5 3 3 0 0 0 6 16.3 3 3 0 0 0 9 20.5a2.5 2.5 0 0 0 3-1.5V5a2.5 2.5 0 0 0-2.5-1.5z" /><Path {...p} d="M14.5 3.5A3 3 0 0 1 17.4 6 3 3 0 0 1 20 9.5a3 3 0 0 1-.6 1.8 3.2 3.2 0 0 1 .6 2.2 3 3 0 0 1-2 2.8 3 3 0 0 1-3 4.2 2.5 2.5 0 0 1-3-1.5" /><Path {...p} d="M8 9.5c1 .2 2 .9 2 2M16 9.5c-1 .2-2 .9-2 2M8.5 15c.8-.6 1.6-.6 2.5 0M15.5 15c-.8-.6-1.6-.6-2.5 0" /></>;
      case 'sparkle': return <><Path {...p} d="M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7z" /><Path {...p} d="M19 3v3M17.5 4.5h3" /></>;
      case 'globe': return <><Circle {...p} cx={12} cy={12} r={9} /><Path {...p} d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" /></>;
      case 'trash': return <><Path {...p} d="M4 7h16M10 11v6M14 11v6" /><Path {...p} d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></>;
      case 'share': return <><Path {...p} d="M12 3v12M7.5 7.5 12 3l4.5 4.5" /><Path {...p} d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></>;
      case 'printer': return <><Path {...p} d="M7 9V3h10v6" /><Rect {...p} x={3} y={9} width={18} height={8} rx={2} /><Path {...p} d="M7 14h10v7H7z" /></>;
      case 'book': return <><Path {...p} d="M4 4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5z" /><Path {...p} d="M4 19.5A1.5 1.5 0 0 0 5.5 21H20v-3" /></>;
      case 'arrowUp': return <><Path {...p} d="M12 19V5" /><Path {...p} d="m6 11 6-6 6 6" /></>;
      case 'arrowDown': return <><Path {...p} d="M12 5v14" /><Path {...p} d="m18 13-6 6-6-6" /></>;
      case 'shield': return <><Path {...p} d="M12 3 4.5 6v5.5c0 4.6 3.1 8.2 7.5 9.5 4.4-1.3 7.5-4.9 7.5-9.5V6z" /><Path {...p} d="m9 12 2 2 4-4" /></>;
      case 'lock': return <><Rect {...p} x={4.5} y={10.5} width={15} height={10} rx={2.5} /><Path {...p} d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></>;
      case 'message': return <Path {...p} d="M20 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.2A8 8 0 1 1 20 12z" />;
      case 'clipboard': return <><Rect {...p} x={5} y={4.5} width={14} height={17} rx={2} /><Path {...p} d="M9 4.5V3h6v1.5M9 11h6M9 15h4" /></>;
      case 'x': return <Path {...p} d="M6 6l12 12M18 6 6 18" />;
      case 'flask': return <><Path {...p} d="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3" /><Path {...p} d="M7 15h10" /></>;
      case 'heart': return <Path {...p} d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z" />;
      case 'drop': return <Path {...p} d="M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10 12 3 12 3z" />;
      case 'user': return <><Circle {...p} cx={12} cy={8} r={4} /><Path {...p} d="M4 21a8 8 0 0 1 16 0" /></>;
      case 'server': return <><Rect {...p} x={3.5} y={4} width={17} height={7} rx={2} /><Rect {...p} x={3.5} y={13} width={17} height={7} rx={2} /><Path {...p} d="M7.5 7.5h.01M7.5 16.5h.01" /></>;
      case 'search': return <><Circle {...p} cx={11} cy={11} r={7} /><Path {...p} d="m20 20-3.5-3.5" /></>;
      case 'send': return <><Path {...p} d="M21 3 10 14" /><Path {...p} d="M21 3l-7 18-4-7-7-4z" /></>;
      case 'mail': return <><Rect {...p} x={3} y={5} width={18} height={14} rx={2.5} /><Path {...p} d="m4 7.5 8 6 8-6" /></>;
      case 'key': return <><Circle {...p} cx={8} cy={14.5} r={4} /><Path {...p} d="m11 11.5 8.5-8.5M16 6.5l2.5 2.5M19.5 3l1.5 1.5" /></>;
      case 'download': return <><Path {...p} d="M12 3v12" /><Path {...p} d="m7 10.5 5 5 5-5" /><Path {...p} d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></>;
      case 'logout': return <><Path {...p} d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" /><Path {...p} d="M15 8l4 4-4 4M19 12H9" /></>;
      case 'eye': return <><Path {...p} d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><Circle {...p} cx={12} cy={12} r={2.8} /></>;
      case 'phone': return <><Rect {...p} x={7} y={2.5} width={10} height={19} rx={2.5} /><Path {...p} d="M11 18h2" /></>;
      case 'monitor': return <><Rect {...p} x={2.5} y={4} width={19} height={13} rx={2} /><Path {...p} d="M8.5 21h7M12 17v4" /></>;
      case 'mic': return <><Rect {...p} x={9} y={3} width={6} height={11} rx={3} /><Path {...p} d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7" /></>;
      case 'activity': return <Path {...p} d="M3 12h4l2.5-7 4 14 2.5-7h5" />;
      case 'users': return <><Circle {...p} cx={9} cy={8.5} r={3.5} /><Path {...p} d="M2.5 20a6.5 6.5 0 0 1 13 0" /><Path {...p} d="M16 5.3a3.5 3.5 0 0 1 0 6.4M18 14.6a6.5 6.5 0 0 1 3.5 5.4" /></>;
      case 'target': return <><Circle {...p} cx={12} cy={12} r={9} /><Circle {...p} cx={12} cy={12} r={5} /><Circle {...p} cx={12} cy={12} r={1.2} /></>;
      case 'wifi': return <><Path {...p} d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" /><Path {...p} d="M8.5 13.5a5 5 0 0 1 7 0M10.3 16a2.5 2.5 0 0 1 3.4 0M12 18.3h.01" /></>;
      case 'cube': return <><Path {...p} d="m12 2.8 8 4.5v9.4l-8 4.5-8-4.5V7.3z" /><Path {...p} d="m4 7.3 8 4.5 8-4.5M12 11.8v9.4" /></>;
      case 'stethoscope': return <><Path {...p} d="M6 3v6a4 4 0 0 0 8 0V3" /><Path {...p} d="M5 3h2M13 3h2M10 13v2.5a4.5 4.5 0 0 0 9 0V13" /><Circle {...p} cx={19} cy={11} r={2} /></>;
      case 'twin': return <><Circle {...p} cx={9} cy={12} r={6} /><Circle {...p} cx={15} cy={12} r={6} /></>;
      case 'play': return <Path {...p} d="M7 4.5v15l12-7.5z" />;
      case 'stop': return <Rect {...p} x={6} y={6} width={12} height={12} rx={2} />;
      case 'plus': return <Path {...p} d="M12 5v14M5 12h14" />;
      case 'minus': return <Path {...p} d="M5 12h14" />;
      case 'pill': return <><Rect {...p} x={2.5} y={8} width={19} height={8} rx={4} transform="rotate(-35 12 12)" /><Path {...p} d="m9.5 8.2 5 7.2" /></>;
      case 'clock': return <><Circle {...p} cx={12} cy={12} r={9} /><Path {...p} d="M12 7v5.5l3.5 2" /></>;
      case 'bell': return <><Path {...p} d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2.5h-15z" /><Path {...p} d="M10 21h4" /></>;
      case 'wind': return <><Path {...p} d="M3 9h10.5a2.5 2.5 0 1 0-2.4-3.2" /><Path {...p} d="M3 13h15a2.7 2.7 0 1 1-2.6 3.5" /><Path {...p} d="M3 17h7" /></>;
      case 'flame': return <Path {...p} d="M12 3c.5 3.5 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2 1-3.3 2-4.2.3 1.5 1 2.3 1.7 2.7C10.2 9 10.5 5.5 12 3z" />;
      case 'moon': return <Path {...p} d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />;
      case 'refresh': return <><Path {...p} d="M20 11a8 8 0 0 0-14.5-3.5L4 9" /><Path {...p} d="M4 4v5h5M4 13a8 8 0 0 0 14.5 3.5L20 15" /><Path {...p} d="M20 20v-5h-5" /></>;
      case 'bed': return <><Path {...p} d="M3 18v-11M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5" /><Circle {...p} cx={7} cy={11} r={1.6} /></>;
      case 'steps': return <><Path {...p} d="M7 4c1.7 0 2.5 1.8 2.5 4s-.6 3.5-.6 5H5.6c0-1.5-1.1-2.8-1.1-5S5.3 4 7 4z" /><Path {...p} d="M5.7 15.500h3.200v1.300a1.6 1.6 0 0 1-3.2 0z" /><Path {...p} d="M17 8c-1.7 0-2.5 1.8-2.5 4s.6 3.5.6 5h3.300c0-1.5 1.1-2.8 1.1-5S18.7 8 17 8z" /><Path {...p} d="M15.1 19.500h3.200v1a1.6 1.6 0 0 1-3.2 0z" /></>;
      case 'sun': return <><Circle {...p} cx={12} cy={12} r={4} /><Path {...p} d="M12 2.500v2.500M12 19v2.500M2.5 12H5M19 12h2.500M5.3 5.3 7 7M17 17l1.7 1.700M5.3 18.7 7 17M17 7l1.7-1.7" /></>;
      case 'thermo': return <><Path {...p} d="M10 13.500V5a2 2 0 0 1 4 0v8.500a4 4 0 1 1-4 0z" /><Path {...p} d="M12 9v7" /></>;
      case 'speaker': return <><Path {...p} d="M4 9.500v5h3.500l4.5 4v-13l-4.5 4z" /><Path {...p} d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11" /></>;
      case 'door': return <><Path {...p} d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3.5 21h17" /><Path {...p} d="M14.5 12.500h.01" /></>;
      case 'grid': return <><Rect {...p} x={3.5} y={3.5} width={7} height={7} rx={1.5} /><Rect {...p} x={13.5} y={3.5} width={7} height={7} rx={1.5} /><Rect {...p} x={3.5} y={13.5} width={7} height={7} rx={1.5} /><Rect {...p} x={13.5} y={13.5} width={7} height={7} rx={1.5} /></>;
      case 'link': return <><Path {...p} d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><Path {...p} d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>;
    }
  })();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {body}
    </Svg>
  );
}
