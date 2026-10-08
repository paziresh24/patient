import type { Transaction } from '@elastic/apm-rum';
import { getElasticRum } from './init';

let routeTx: Transaction | undefined;

export function startRouteChange() {
  routeTx = getElasticRum()?.startTransaction('route-change', 'route-change', {
    managed: true,
    canReuse: true,
  });
  // Keep it open until Next reports the route complete, even if every fetch ended.
  routeTx?.block(true);
}

export function endRouteChange(routePattern: string, failed = false) {
  if (!routeTx) return;
  routeTx.name = routePattern;
  if (failed) routeTx.addLabels({ route_change_error: true });
  routeTx.block(false);
  routeTx = undefined;
}

export { initElasticRum } from './init';
