import { computerAction } from './engine.js?v=1.16.0';

self.onmessage = ({ data: position }) => {
  const deadline = performance.now() + 800;
  self.postMessage(computerAction(position, Math.random, 'off', 'hard', { deadline }));
};
