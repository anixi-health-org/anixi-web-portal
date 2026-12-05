// Jest runs in jsdom, which lacks TextEncoder/TextDecoder on Node 20 (CI). React Router needs them.
import { TextDecoder, TextEncoder } from 'util';

Object.assign(globalThis, { TextEncoder, TextDecoder });
