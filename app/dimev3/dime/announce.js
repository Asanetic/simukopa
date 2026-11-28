// The outcome of an action, in a popup on top so nobody has to scroll to find it.
import { MosyNotify } from '../../MosyUtils/ActionModals';

const LOOK = { ok: ['check-circle', 'text-success'], warn: ['exclamation-triangle', 'text-warning'], fail: ['times-circle', 'text-danger'] };

export const announce = (tone, message) => MosyNotify({ message, icon: LOOK[tone][0], iconColor: LOOK[tone][1], addTimer: false });
