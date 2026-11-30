/** 应用组装注入云端依赖；目录选择只在当前认证代次内有效。 */
import type { CloudClient, Rsp } from '@health-cv-app/cloud-client'
import type { AuthSessionManager } from '../auth/session'
import type { QueryClient } from '@tanstack/react-query'
import type { AppQueries } from '../query/resources'
import { findCloudMeasurementPlan } from './cloudPlan'
import type { ProductMeasurementMethod } from './cloudPlan'
import type { CloudWorkflowOptions } from './cloudWorkflow'

/** 将产品目录门控与原有接触式写链组装到当前认证代次。 */
export function createMeasurementServices(client: CloudClient, auth: AuthSessionManager, queries: AppQueries, queryClient: QueryClient, collectClientMetadata: CloudWorkflowOptions['collectClientMetadata']) {
  const plans = new Map<ProductMeasurementMethod, { generation: number; model: Rsp.Models.AvailableModel }>()
  return {
    async prepare(method: ProductMeasurementMethod, signal?: AbortSignal) {
      const generation = auth.getSessionGeneration()
      const model = await findCloudMeasurementPlan(client, auth, method, generation, signal)
      if (!auth.isAuthenticatedAt(generation)) throw new Error('session-changed')
      plans.set(method, { generation, model })
    },
    getPlan(method: ProductMeasurementMethod, generation: number) {
      const selected = plans.get(method)
      return selected?.generation === generation && auth.isAuthenticatedAt(generation) ? selected.model : null
    },
    workflowOptions: {
      client, auth, collectClientMetadata,
      invalidateMeasurements: (generation: number) => queries.invalidateMeasurements(generation),
      async readTask(taskId: number, generation: number, signal: AbortSignal) {
        if (!auth.isAuthenticatedAt(generation)) throw new Error('session-changed')
        const resource = queries.task(taskId)
        return queryClient.fetchQuery({
          ...resource, staleTime: 0,
          queryFn: ({ signal: querySignal }) => {
            const controller = new AbortController()
            const abort = () => controller.abort()
            signal.addEventListener('abort', abort, { once: true })
            querySignal.addEventListener('abort', abort, { once: true })
            if (signal.aborted || querySignal.aborted) controller.abort()
            return auth.runProtected((options) => client.tasks.getById(taskId, options), { signal: controller.signal }, generation)
              .finally(() => { signal.removeEventListener('abort', abort); querySignal.removeEventListener('abort', abort) })
          },
        })
      },
    } satisfies Omit<CloudWorkflowOptions, 'onChange'>,
  }
}
export interface MeasurementServices {
  prepare(method: ProductMeasurementMethod, signal?: AbortSignal): Promise<void>
  getPlan(method: ProductMeasurementMethod, generation: number): Rsp.Models.AvailableModel | null
  workflowOptions: Omit<CloudWorkflowOptions, 'onChange'>
}
