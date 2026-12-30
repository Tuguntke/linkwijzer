import { behandel } from '../../server/api.js';
export const onRequest = ({ request, env }) => behandel(request, env);
