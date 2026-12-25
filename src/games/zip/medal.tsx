/** The power signs as small pictures, for the bar and the help page. */
import type { Treat } from '../../kit/treats';

const LOOK: Record<Treat, [string, string]> = {
  heart: ['#c2264f', 'M12 20.5 4.3 12.7C1.4 9.7 3.2 4.8 7.2 4.8c2 0 3.6 1 4.8 2.9 1.2-1.9 2.8-2.9 4.8-2.9 4 0 5.8 4.9 2.9 7.9Z'],
  volt: ['#1d7d9f', 'M13.5 2 4.8 13.7h5.7L9.5 22l9-12h-5.7Z'],
  shield: ['#1d5f9c', 'M12 2.2 20 5v6.3c0 5-3.3 8.7-8 10.5-4.7-1.8-8-5.5-8-10.5V5Z'],
  magnet: ['#a82a48', 'M4 3.5h5v8.3a3 3 0 0 0 6 0V3.5h5v8.3a8 8 0 0 1-16 0Z'],
  star: ['#b8790f', 'm12 2 2.9 6.6 7.1.7-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.3l7.1-.7Z'],
};
export const medal = (kind: Treat, size = 54) => {
  const [color, path] = LOOK[kind];
  return <svg width={size} height={size} viewBox="0 0 54 54" style={{ flex: 'none' }} aria-hidden="true"><circle cx="27" cy="27" r="26" fill={color} stroke="#ffdf96" stroke-width="2" /><path d={path} fill="#fff6dc" transform="translate(11 11) scale(1.33)" />{kind === 'magnet' && <path d="M16.3 15.7h6.6v4.5h-6.6ZM31 15.7h6.7v4.5H31Z" fill="#8fd0ff" />}</svg>;
};
