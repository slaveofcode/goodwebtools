import type { ReactNode } from 'react';

/** Labelled sketches (not to scale) for the shapes in geometry.lib. `n(key)` gives the text for a measurement. */
export function ShapeDrawing({ id, n, label, diameter }: { id: string; n: (key: string) => string; label: string; diameter: boolean }) {
  const T = (x: number, y: number, key: string, anchor: 'start' | 'middle' | 'end' = 'middle') => <text key={`${key}${x}${y}`} x={x} y={y} textAnchor={anchor} stroke="none" className="fill-foreground" fontSize="13" fontWeight="700">{n(key)}</text>;
  const D = (d: string) => <path d={d} className="fill-lime-200 dark:fill-lime-900/60" />;
  const H = (d: string) => <path d={d} fill="none" strokeDasharray="5 4" strokeWidth="1.5" />;
  const E = (cx: number, cy: number, rx: number, ry: number) => <ellipse cx={cx} cy={cy} rx={rx} ry={ry} className="fill-lime-200 dark:fill-lime-900/60" />;
  /** A radius line, or the full diameter when that is what was measured. */
  const R = (cx: number, cy: number, r: number) => <path d={`M${diameter ? cx - r : cx} ${cy}H${cx + r}`} strokeWidth="1.5" />;
  const pic: Record<string, () => ReactNode> = {
    square: () => <>{D('M70 25h110v110h-110z')}{T(125, 153, 's')}{T(188, 84, 's', 'start')}</>,
    rectangle: () => <>{D('M40 35h170v90h-170z')}{T(125, 143, 'l')}{T(202, 84, 'w', 'end')}</>,
    triangle: () => <>{D('M40 130L110 25L210 130z')}{H('M110 25V130')}{T(125, 148, 'b')}{T(116, 95, 'h', 'start')}</>,
    triangle3: () => <>{D('M40 130L110 25L210 130z')}{T(125, 148, 'a')}{T(168, 70, 'b', 'start')}{T(66, 78, 'c', 'end')}</>,
    circle: () => <>{E(125, 82, 62, 62)}{R(125, 82, 62)}{T(diameter ? 125 : 156, 76, 'r')}</>,
    trapezoid: () => <>{D('M35 130L75 35H170L215 130z')}{H('M100 35V130')}{T(125, 148, 'a')}{T(122, 28, 'b')}{T(106, 90, 'h', 'start')}</>,
    parallelogram: () => <>{D('M35 130L80 35H215L170 130z')}{H('M80 35V130')}{T(103, 148, 'b')}{T(86, 90, 'h', 'start')}</>,
    rhombus: () => <>{D('M30 82L125 25L220 82L125 139z')}{H('M30 82H220M125 25V139')}{T(80, 76, 'd2')}{T(131, 102, 'd1', 'start')}</>,
    kite: () => <>{D('M125 15L200 60L125 150L50 60z')}{H('M50 60H200M125 15V150')}{T(204, 64, 'd1', 'start')}{T(131, 82, 'd2', 'start')}</>,
    ellipse: () => <>{E(125, 82, 95, 52)}{H('M125 82H220M125 82V30')}{T(172, 76, 'a')}{T(119, 60, 'b', 'end')}</>,
    sector: () => <>{D('M60 135L190 135A130 130 0 0 0 125 22.4z')}<path d="M88 135A28 28 0 0 0 74 110.7" fill="none" strokeWidth="1.5" />{T(130, 152, 'r')}{T(94, 122, 'angle', 'start')}</>,
    polygon: () => <>{D('M190 82L157 139H93L60 82L93 25H157z')}{T(125, 156, 's')}{T(125, 87, 'n')}</>,
    ring: () => <>{E(125, 82, 66, 66)}<circle cx="125" cy="82" r="36" className="fill-background" /><path d="M125 82H161M125 82L78 35" strokeWidth="1.5" />{T(143, 98, 'r')}{T(74, 28, 'R', 'end')}</>,
    land: () => <>{D('M35 125L70 30L200 45L215 140z')}{H('M70 30L215 140')}{T(140, 28, 'a')}{T(212, 90, 'b', 'start')}{T(120, 152, 'c')}{T(46, 78, 'd', 'end')}{T(105, 105, 'e')}</>,
    cube: () => <>{D('M65 55h80v80h-80z')}{D('M65 55l35-30h80l-35 30z')}{D('M145 55l35-30v80l-35 30z')}{T(105, 153, 's')}{T(186, 70, 's', 'start')}</>,
    cuboid: () => <>{D('M40 65h125v65h-125z')}{D('M40 65l35-30h125l-35 30z')}{D('M165 65l35-30v65l-35 30z')}{T(102, 148, 'l')}{T(190, 128, 'w', 'start')}{T(206, 72, 'h', 'start')}</>,
    cylinder: () => <>{D('M70 38V128A55 15 0 0 0 180 128V38')}{E(125, 38, 55, 15)}{R(125, 38, 55)}{T(125, 17, 'r')}{T(187, 90, 'h', 'start')}</>,
    cone: () => <>{D('M65 128L125 18L185 128A60 15 0 0 1 65 128z')}{H('M125 18V128')}{H(`M${diameter ? 65 : 125} 128H185`)}{T(130, 112, 'h', 'start')}{T(125, 162, 'r')}</>,
    sphere: () => <>{E(125, 82, 62, 62)}{H('M63 82A62 16 0 0 1 187 82')}<path d="M63 82A62 16 0 0 0 187 82" fill="none" strokeWidth="1.5" />{R(125, 82, 62)}{T(diameter ? 125 : 150, 116, 'r')}</>,
    hemisphere: () => <>{D('M55 60A70 70 0 0 0 195 60')}{E(125, 60, 70, 17)}{R(125, 60, 70)}{T(125, 34, 'r')}</>,
    pyramid: () => <>{D('M40 125L115 18L150 145z')}{D('M150 145L115 18L210 110z')}{H('M115 18V124')}{T(88, 158, 'l')}{T(188, 144, 'w', 'start')}{T(110, 92, 'h', 'end')}</>,
    prism: () => <>{D('M40 130L75 55L110 130z')}{D('M75 55L175 30L210 105L110 130z')}{T(75, 148, 'a')}{T(100, 86, 'b', 'start')}{T(52, 88, 'c', 'end')}{T(168, 137, 'h')}</>,
    frustum: () => <>{D('M60 35L85 128A40 11 0 0 0 165 128L190 35')}{E(125, 35, 65, 16)}<path d="M125 35H190" strokeWidth="1.5" />{H('M125 35V128H165')}{T(125, 14, 'R')}{T(125, 156, 'r')}{T(119, 90, 'h', 'end')}</>,
    pipe: () => <>{D('M70 40V128A55 15 0 0 0 180 128V40')}{E(125, 40, 55, 16)}<ellipse cx="125" cy="40" rx="36" ry="9" className="fill-background" />{T(65, 26, 'R', 'end')}<path d="M125 40L72 28M125 40H161" strokeWidth="1.5" />{T(150, 18, 'r')}{T(187, 92, 'h', 'start')}</>,
  };
  return <svg viewBox="0 0 250 165" role="img" aria-label={label} className="w-full max-w-sm stroke-foreground" strokeWidth="2" strokeLinejoin="round" data-testid="drawing">{pic[id]?.()}</svg>;
}
