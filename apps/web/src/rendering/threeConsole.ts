import { setConsoleFunction } from 'three';

/**
 * Side-effect module: import it wherever a react-three-fiber Canvas is created.
 *
 * three r183+ prints "Clock has been deprecated" every time a THREE.Clock is constructed, and
 * @react-three/fiber (9.8, the latest stable release) builds one inside every Canvas, so each
 * screen and each tutorial picture logs it again. We cannot change the library, and our own code
 * does not construct a Clock, so exactly that one notice is dropped here. Every other three
 * message still reaches the console unchanged.
 */
setConsoleFunction((type, message, ...params) => {
  if (type === 'warn' && typeof message === 'string' && message.includes('Clock: This module has been deprecated')) return;
  console[type](message, ...params);
});
