/** 通过认证会话门控本人账号、资料、模型和任务服务端查询。 */

import { focusManager, onlineManager, type QueryClient, type QueryObserverOptions } from '@tanstack/react-query';
import type { CloudClient, Req, Rsp } from '@health-cv-app/cloud-client';

import { AuthSessionError, type AuthSessionManager } from '../auth/session';
import type { AuthScope } from '../auth/scope';
import { createServerQueryKeys } from './keys';

/** 描述认证代次门控的 React Query 资源查询。 */
export interface ProtectedQueryOptions<TData> {
  /** 包含服务、渠道、会话代次和资源参数的查询键。 */
  queryKey: readonly unknown[];
  /** 仅在指定代次已确认认证时允许查询。 */
  enabled: boolean;
  /** 新鲜期（毫秒）；任务详情可基于最新缓存响应动态计算。 */
  staleTime?: NonNullable<QueryObserverOptions<TData>['staleTime']>;
  /** 通过认证保护入口执行一次资源请求。 */
  queryFn: (context: { signal: AbortSignal }) => Promise<TData>;
  /** 区间错误后只允许用户显式重取，避免集合持续变化导致自动循环。 */
  refetchOnWindowFocus?: QueryObserverOptions<TData>['refetchOnWindowFocus'];
  refetchOnReconnect?: QueryObserverOptions<TData>['refetchOnReconnect'];
  refetchOnMount?: QueryObserverOptions<TData>['refetchOnMount'];
}

/** 描述资料 PATCH 的 Query Mutation 变量。 */
export interface ProfileMutationVariables {
  /** 只包含本次明确提交的资料字段。 */
  profile: Req.Users.ProfilePatchRequest;
  /** 可取消的单次更新信号。 */
  signal?: AbortSignal;
}

/** 描述资料 PATCH 使用的受保护变更配置。 */
export interface ProfileMutationOptions {
  /** 按作用域和会话代次隔离的变更键。 */
  mutationKey: readonly unknown[];
  /** 显式关闭该变更的通用自动重试。 */
  retry: false;
  /** 返回后端更新后的完整资料。 */
  mutationFn: (variables: ProfileMutationVariables) => Promise<Rsp.Users.MyProfile>;
  /** 以完整服务端响应更新当前会话资料缓存。 */
  onSuccess: (profile: Rsp.Users.MyProfile) => void;
}

/** 描述提交意见反馈的 Query Mutation 变量。 */
export interface FeedbackMutationVariables {
  /** 仅包含允许字段的用户反馈提交载荷。 */
  payload: Req.Feedbacks.CreateFeedbackRequest;
  /** 可取消的单次提交信号。 */
  signal?: AbortSignal;
}

/** 描述提交意见反馈使用的受保护变更配置。 */
export interface FeedbackMutationOptions {
  /** 按作用域和会话代次隔离的变更键。 */
  mutationKey: readonly unknown[];
  /** 显式关闭写入重试，避免网络超时产生重复反馈。 */
  retry: false;
  /** 提交反馈并返回服务端创建的反馈详情。 */
  mutationFn: (variables: FeedbackMutationVariables) => Promise<Rsp.Feedbacks.FeedbackDetail>;
  /** 提交成功后使当前认证代次的历史反馈分页缓存失效。 */
  onSuccess: (feedback: Rsp.Feedbacks.FeedbackDetail) => void;
}

/** 描述上传私有头像的 Query Mutation 变量。 */
export interface UploadAvatarMutationVariables {
  /** 要上传的本地静态图片引用。 */
  file: Req.Users.AvatarFileReference;
  /** 可取消的单次上传信号。 */
  signal?: AbortSignal;
}

/** 描述上传私有头像使用的受保护变更配置。 */
export interface UploadAvatarMutationOptions {
  /** 按作用域和会话代次隔离的变更键。 */
  mutationKey: readonly unknown[];
  /** 显式关闭写入重试。 */
  retry: false;
  /** 上传头像并返回受保护相对地址。 */
  mutationFn: (variables: UploadAvatarMutationVariables) => Promise<Rsp.Users.AvatarUploadResponse>;
  /** 上传成功后更新本人账号缓存并刷新当前代次头像。 */
  onSuccess: (response: Rsp.Users.AvatarUploadResponse) => void;
}

/** 描述删除私有头像的 Query Mutation 变量。 */
export interface DeleteAvatarMutationVariables {
  /** 可取消的单次删除信号。 */
  signal?: AbortSignal;
}

/** 描述删除私有头像使用的受保护变更配置。 */
export interface DeleteAvatarMutationOptions {
  /** 按作用域和会话代次隔离的变更键。 */
  mutationKey: readonly unknown[];
  /** 显式关闭写入重试。 */
  retry: false;
  /** 删除当前账号私有头像。 */
  mutationFn: (variables?: DeleteAvatarMutationVariables) => Promise<null>;
  /** 删除成功后将当前代次本人头像地址与内存头像缓存置空。 */
  onSuccess: () => void;
}

/** 描述修改用户名的 Query Mutation 变量。 */
export interface ChangeUsernameMutationVariables {
  /** 仅包含当前密码与新用户名。 */
  payload: Req.Users.ChangeUsernameRequest;
  /** 可取消的单次请求信号。 */
  signal?: AbortSignal;
}

/** 描述修改用户名使用的受保护变更配置。 */
export interface ChangeUsernameMutationOptions {
  /** 按作用域和会话代次隔离的变更键。 */
  mutationKey: readonly unknown[];
  /** 显式关闭写入重试，避免消耗密码限流额度或重放改名。 */
  retry: false;
  /** 提交改名并返回服务端账号摘要。 */
  mutationFn: (variables: ChangeUsernameMutationVariables) => Promise<Rsp.Users.UserAccount>;
}

/** 描述修改登录密码的 Query Mutation 变量。 */
export interface ChangePasswordMutationVariables {
  /** 仅包含当前密码与新密码。 */
  payload: Req.Users.ChangePasswordRequest;
  /** 可取消的单次请求信号。 */
  signal?: AbortSignal;
}

/** 描述修改登录密码使用的受保护变更配置。 */
export interface ChangePasswordMutationOptions {
  /** 按作用域和会话代次隔离的变更键。 */
  mutationKey: readonly unknown[];
  /** 显式关闭写入重试，避免消耗密码限流额度。 */
  retry: false;
  /** 提交改密并返回 null。 */
  mutationFn: (variables: ChangePasswordMutationVariables) => Promise<null>;
}

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** 纯 JS Base64 编码，供测试环境与无 FileReader 的运行时将头像字节转为内存 data URI。 */
function encodeBytesToBase64(bytes: Uint8Array): string {
  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!;
    const hasB = i + 1 < bytes.length;
    const hasC = i + 2 < bytes.length;
    const b = hasB ? bytes[i + 1]! : 0;
    const c = hasC ? bytes[i + 2]! : 0;
    const triple = (a << 16) | (b << 8) | c;
    output += BASE64_ALPHABET[(triple >> 18) & 0x3f];
    output += BASE64_ALPHABET[(triple >> 12) & 0x3f];
    output += hasB ? BASE64_ALPHABET[(triple >> 6) & 0x3f] : '=';
    output += hasC ? BASE64_ALPHABET[triple & 0x3f] : '=';
  }
  return output;
}

/** 规范化响应媒体类型，默认按服务端头像输出 image/jpeg 处理。 */
function normalizeImageMime(contentType: string | null): string {
  const mime = contentType?.split(';')[0]?.trim().toLowerCase();
  if (mime && mime.startsWith('image/')) {
    return mime;
  }
  return 'image/jpeg';
}

/** 将鉴权下载的头像 Blob 转为仅存于内存的 data URI，并在读取后释放原生 Blob。 */
async function blobToDataUri(blob: Blob, contentType: string | null): Promise<string> {
  const mime = normalizeImageMime(contentType);
  const nativeBlob = blob as Blob & { close?: () => void };
  try {
    if (typeof FileReader !== 'undefined') {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string' && reader.result.startsWith('data:')) {
            resolve(reader.result);
          } else {
            reject(new Error('头像数据读取失败'));
          }
        };
        reader.onerror = () => reject(new Error('头像数据读取失败'));
        reader.onabort = () => reject(new Error('头像数据读取已取消'));
        reader.readAsDataURL(blob);
      });
      const commaIndex = dataUrl.indexOf(',');
      if (commaIndex > 0) {
        const prefix = dataUrl.slice(0, commaIndex);
        if (!prefix.startsWith('data:image/')) {
          return `data:${mime};base64,${dataUrl.slice(commaIndex + 1)}`;
        }
      }
      return dataUrl;
    }

    if (typeof blob.arrayBuffer === 'function') {
      const buffer = await blob.arrayBuffer();
      return `data:${mime};base64,${encodeBytesToBase64(new Uint8Array(buffer))}`;
    }

    throw new Error('头像读取能力不可用');
  } finally {
    nativeBlob.close?.();
  }
}

/** 判断异常是否为服务端返回的 404 未找到（用于无头像回退）。 */
function isNotFoundApiError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'kind' in error &&
    error.kind === 'api' &&
    'status' in error &&
    error.status === 404
  );
}

/** 一个完整筛选区间的唯一缓存；未完成数据不能用于最终趋势或统计。 */
export interface MeasurementHistoryData {
  items: Rsp.Measurements.MeasurementRecord[];
  total: number;
  complete: boolean;
  error: unknown | null;
}

/** 历史页的筛选身份不包含分页；分页属于同一整段读取。 */
export type MeasurementHistoryParams = Pick<Req.Measurements.MeasurementListParams, 'metric' | 'from' | 'to'>;

/** 独立历史记录页的单页分页查询参数。 */
export interface MeasurementHistoryPageParams extends MeasurementHistoryParams {
  /** 本页偏移量，从 0 开始。 */
  offset: number;
  /** 本页最大条数，历史记录页固定为 50。 */
  limit: number;
}

/** 表示 offset 分页期间已发现集合变化，而不是已取得完整快照。 */
class MeasurementCollectionChangedError extends Error {
  constructor() {
    super('健康记录已变化，请刷新后重试');
    this.name = 'MeasurementCollectionChangedError';
  }
}

/** 公开本人账号、资料、模型和任务的认证门控查询配置。 */
export interface AppQueries {
  /** 本人账号身份查询。 */
  me(): ProtectedQueryOptions<Rsp.Users.UserAccount>;
  /** 鉴权读取当前账号私有头像内存 data URI；无头像或 404 返回 null。 */
  avatar(hasAvatar?: boolean): ProtectedQueryOptions<string | null>;
  /** 本人健康资料查询。 */
  profile(): ProtectedQueryOptions<Rsp.Users.MyProfile>;
  /** 普通渠道模型目录查询。 */
  models(query?: Req.Models.ModelListParams): ProtectedQueryOptions<Rsp.Models.AvailableModelPage>;
  /** 任务摘要分页查询。 */
  tasks(query?: Req.Tasks.TaskListParams): ProtectedQueryOptions<Rsp.Tasks.TaskPage>;
  /** 单个任务详情查询。 */
  task(taskId: number): ProtectedQueryOptions<Rsp.Tasks.TaskDetail>;
  /** 读取五项最新有效结果；刷新失败由查询状态保留旧值与错误。 */
  latestMeasurements(): ProtectedQueryOptions<Rsp.Measurements.LatestMeasurements>;
  /** 连续取得完整区间；显式重新读取始终从 offset=0 开始。 */
  measurementHistory(query: MeasurementHistoryParams): ProtectedQueryOptions<MeasurementHistoryData>;
  /** 按单页 offset/limit 读取历史记录分页，不整段拉取全区间。 */
  measurementHistoryPage(query: MeasurementHistoryPageParams): ProtectedQueryOptions<Rsp.Measurements.MeasurementPage>;
  /** 已知新有效任务后丢弃旧区间，读取服务端权威结果而不追加本地读数。 */
  invalidateMeasurements(generation?: number): Promise<void>;
  /** 按单页 offset/limit 读取当前渠道历史意见反馈。 */
  feedbacks(query?: Req.Feedbacks.FeedbackListParams): ProtectedQueryOptions<Rsp.Feedbacks.FeedbackPage>;
  /** 提交一条意见反馈并在成功后使当前认证代次的反馈缓存失效。 */
  createFeedback(): FeedbackMutationOptions;
  /** 更新本人资料并写回完整服务端响应。 */
  updateProfile(): ProfileMutationOptions;
  /** 上传或替换本人私有头像并刷新当前代次头像缓存。 */
  uploadAvatar(): UploadAvatarMutationOptions;
  /** 删除本人私有头像并清空当前代次头像缓存。 */
  deleteAvatar(): DeleteAvatarMutationOptions;
  /** 修改当前账号登录用户名（不重试，不自动登出）。 */
  changeUsername(): ChangeUsernameMutationOptions;
  /** 修改当前账号登录密码（不重试，不自动登出）。 */
  changePassword(): ChangePasswordMutationOptions;
}

/** 组装按当前认证代次隔离的资源查询和资料更新配置。 */
export function createAppQueries(
  client: CloudClient,
  auth: AuthSessionManager,
  queryClient: QueryClient,
  scope: AuthScope,
): AppQueries {
  return {
    /** 读取当前账号公开身份。 */
    me() {
      const generation = auth.getSessionGeneration();
      const keys = createServerQueryKeys(scope, generation);
      return {
        queryKey: keys.me,
        enabled: auth.isAuthenticatedAt(generation),
        staleTime: 60_000,
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          auth.runProtected((options) => client.users.getMe(options), { signal }, generation),
      };
    },
    /** 鉴权读取当前账号私有头像，将 Blob 转为内存 data URI，404 视为无头像（null）。 */
    avatar(hasAvatar = true) {
      const generation = auth.getSessionGeneration();
      const keys = createServerQueryKeys(scope, generation);
      return {
        queryKey: keys.avatar,
        enabled: auth.isAuthenticatedAt(generation) && hasAvatar,
        staleTime: 60_000,
        async queryFn({ signal }: { signal: AbortSignal }): Promise<string | null> {
          try {
            const download = await auth.runProtected(
              (options) => client.users.getAvatar(options),
              { signal },
              generation,
            );
            if (!auth.isAuthenticatedAt(generation)) {
              throw new AuthSessionError('session-changed');
            }
            return await blobToDataUri(download.body, download.contentType);
          } catch (error) {
            if (isNotFoundApiError(error)) {
              return null;
            }
            throw error;
          }
        },
      };
    },
    /** 读取本人健康资料；资料只保留在当前服务端查询缓存。 */
    profile() {
      const generation = auth.getSessionGeneration();
      const keys = createServerQueryKeys(scope, generation);
      return {
        queryKey: keys.profile,
        enabled: auth.isAuthenticatedAt(generation),
        staleTime: 60_000,
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          auth.runProtected((options) => client.users.getProfile(options), { signal }, generation),
      };
    },
    /** 读取当前普通渠道的模型目录。 */
    models(query?: Req.Models.ModelListParams) {
      const generation = auth.getSessionGeneration();
      const keys = createServerQueryKeys(scope, generation);
      return {
        queryKey: keys.models(query?.offset, query?.limit),
        enabled: auth.isAuthenticatedAt(generation),
        staleTime: 1_800_000,
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          auth.runProtected((options) => client.models.list(query, options), { signal }, generation),
      };
    },
    /** 读取当前账号任务摘要分页。 */
    tasks(query?: Req.Tasks.TaskListParams) {
      const generation = auth.getSessionGeneration();
      const keys = createServerQueryKeys(scope, generation);
      return {
        queryKey: keys.tasks(query?.offset, query?.limit),
        enabled: auth.isAuthenticatedAt(generation),
        staleTime: 30_000,
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          auth.runProtected((options) => client.tasks.list(query, options), { signal }, generation),
      };
    },
    /** 读取单个任务详情，不把任务失败状态改写为通信错误。 */
    task(taskId: number) {
      const generation = auth.getSessionGeneration();
      const keys = createServerQueryKeys(scope, generation);
      return {
        queryKey: keys.task(taskId),
        enabled: auth.isAuthenticatedAt(generation),
        staleTime: (query) => {
          const status = query.state.data?.status;
          return status === 'SUCCEEDED' || status === 'FAILED' ? 300_000 : 0;
        },
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          auth.runProtected((options) => client.tasks.getById(taskId, options), { signal }, generation),
      };
    },
    latestMeasurements() {
      const generation = auth.getSessionGeneration();
      const keys = createServerQueryKeys(scope, generation);
      return {
        queryKey: keys.latestMeasurements,
        enabled: auth.isAuthenticatedAt(generation),
        staleTime: 30_000,
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          auth.runProtected((options) => client.measurements.latest(options), { signal }, generation),
      };
    },
    measurementHistory(query: MeasurementHistoryParams) {
      const generation = auth.getSessionGeneration();
      // 复制请求筛选，避免调用方修改对象后出现 key 与实际请求不一致。
      const filter = { metric: query.metric, from: query.from, to: query.to };
      const queryKey = createServerQueryKeys(scope, generation).measurementHistory(filter.metric, filter.from, filter.to);
      const canAutoRefetch: NonNullable<QueryObserverOptions<MeasurementHistoryData>['refetchOnWindowFocus']> =
        (cached) => !cached.state.data?.error;
      return {
        queryKey,
        enabled: auth.isAuthenticatedAt(generation),
        staleTime: 30_000,
        refetchOnWindowFocus: canAutoRefetch,
        refetchOnReconnect: canAutoRefetch,
        refetchOnMount: canAutoRefetch,
        async queryFn({ signal }: { signal: AbortSignal }): Promise<MeasurementHistoryData> {
          const previous = queryClient.getQueryData<MeasurementHistoryData>(queryKey);
          const assertCurrent = () => {
            if (!auth.isAuthenticatedAt(generation)) throw new AuthSessionError('session-changed');
            if (signal.aborted) throw new AuthSessionError('operation-cancelled');
          };
          // 只允许发现集合变化后整段自动重读一次；通信失败从不自动重试。
          for (let attempt = 0; attempt < 2; attempt += 1) {
            const items: Rsp.Measurements.MeasurementRecord[] = [];
            const ids = new Set<string>();
            let total = 0;
            let offset = 0;
            try {
              assertCurrent();
              while (true) {
                const page = await auth.runProtected(
                  (options) => client.measurements.list({ ...filter, offset, limit: 100 }, options),
                  { signal },
                  generation,
                );
                assertCurrent();
                if (offset > 0 && page.total !== total) throw new MeasurementCollectionChangedError();
                if (!Number.isInteger(page.total) || page.total < 0 ||
                    page.offset !== offset || !Number.isInteger(page.limit) || page.limit < 1 || page.limit > 100 ||
                    page.items.length > page.limit || offset + page.items.length > page.total) {
                  throw new Error('健康记录分页响应无效，请重新查询');
                }
                total = page.total;
                for (const record of page.items) {
                  if (ids.has(record.recordId)) throw new MeasurementCollectionChangedError();
                  ids.add(record.recordId);
                  items.push(record);
                }
                if (items.length === total) return { items, total, complete: true, error: null };
                if (page.items.length !== page.limit) throw new Error('健康记录区间尚未完整，请重新查询');
                offset = page.offset + page.limit;
              }
            } catch (error) {
              assertCurrent();
              if (error instanceof MeasurementCollectionChangedError) {
                const incomplete = previous?.complete ? { ...previous, error } : { items: [], total: 0, complete: false, error };
                const active = queryClient.getQueryCache().find({ queryKey, exact: true })?.isActive();
                if (attempt === 0 && active && focusManager.isFocused() && onlineManager.isOnline()) continue;
                return incomplete;
              }
              // 旧完整结果仍属于同一区间和代次，可以明确标记未刷新，而不是变成空记录。
              return previous?.complete
                ? { ...previous, error }
                : { items: [], total, complete: false, error };
            }
          }
          // 循环的第二轮必定返回或抛出；不会以占位数据伪装完整区间。
          throw new MeasurementCollectionChangedError();
        },
      };
    },
    measurementHistoryPage(query: MeasurementHistoryPageParams) {
      const generation = auth.getSessionGeneration();
      const filter = {
        metric: query.metric,
        from: query.from,
        to: query.to,
        offset: query.offset,
        limit: query.limit,
      };
      const queryKey = createServerQueryKeys(scope, generation).measurementHistoryPage(
        filter.metric,
        filter.from,
        filter.to,
        filter.offset,
        filter.limit,
      );
      return {
        queryKey,
        enabled: auth.isAuthenticatedAt(generation),
        staleTime: 30_000,
        async queryFn({ signal }: { signal: AbortSignal }): Promise<Rsp.Measurements.MeasurementPage> {
          const page = await auth.runProtected(
            (options) => client.measurements.list(filter, options),
            { signal },
            generation,
          );
          if (!Number.isInteger(page.total) || page.total < 0 ||
              page.offset !== filter.offset || !Number.isInteger(page.limit) || page.limit < 1 ||
              page.items.length > page.limit || page.offset + page.items.length > page.total) {
            throw new Error('健康记录分页响应无效，请重新查询');
          }
          return page;
        },
      };
    },
    async invalidateMeasurements(generation = auth.getSessionGeneration()) {
      if (!auth.isAuthenticatedAt(generation)) return;
      const keys = createServerQueryKeys(scope, generation);
      const root = [...keys.root, 'measurements'] as const;
      await queryClient.cancelQueries({ queryKey: root });
      if (!auth.isAuthenticatedAt(generation)) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.latestMeasurements, exact: true, refetchType: 'all' }),
        // 取消旧轮后整段重读；刷新期间仍保留同区间上次完整展示。
        queryClient.invalidateQueries({ queryKey: [...root, 'history'] }),
        queryClient.invalidateQueries({ queryKey: [...root, 'records'] }),
      ]);
    },
    /** 读取当前渠道单页历史意见反馈。 */
    feedbacks(query?: Req.Feedbacks.FeedbackListParams) {
      const generation = auth.getSessionGeneration();
      const keys = createServerQueryKeys(scope, generation);
      const filter = {
        offset: query?.offset,
        limit: query?.limit,
      };
      return {
        queryKey: keys.feedbacks(filter.offset, filter.limit),
        enabled: auth.isAuthenticatedAt(generation),
        staleTime: 30_000,
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          auth.runProtected((options) => client.feedbacks.list(filter, options), { signal }, generation),
      };
    },
    /** 提交意见反馈，成功后失效当前认证代次的历史反馈缓存。 */
    createFeedback() {
      const generation = auth.getSessionGeneration();
      const keys = createServerQueryKeys(scope, generation);
      return {
        mutationKey: keys.createFeedback,
        retry: false,
        mutationFn: ({ payload, signal }: FeedbackMutationVariables): Promise<Rsp.Feedbacks.FeedbackDetail> =>
          auth.runProtected(
            (options) => client.feedbacks.create(payload, options),
            { signal },
            generation,
          ),
        onSuccess: () => {
          if (auth.isAuthenticatedAt(generation)) {
            void queryClient.invalidateQueries({ queryKey: keys.feedbacksRoot });
          }
        },
      };
    },
    /** 局部 PATCH 成功后用服务端完整资料替换当前会话缓存。 */
    updateProfile() {
      const generation = auth.getSessionGeneration();
      const keys = createServerQueryKeys(scope, generation);
      return {
        mutationKey: keys.updateProfile,
        retry: false,
        mutationFn: ({ profile, signal }: ProfileMutationVariables): Promise<Rsp.Users.MyProfile> =>
          auth.runProtected(
            (options) => client.users.updateProfile(profile, options),
            { signal },
            generation,
          ),
        onSuccess: (profile: Rsp.Users.MyProfile) => {
          if (auth.isAuthenticatedAt(generation)) {
            queryClient.setQueryData(keys.profile, profile);
          }
        },
      };
    },
    /** 上传私有头像成功后更新本人 avatarUrl 并强制刷新当前代次头像缓存。 */
    uploadAvatar() {
      const generation = auth.getSessionGeneration();
      const keys = createServerQueryKeys(scope, generation);
      return {
        mutationKey: keys.uploadAvatar,
        retry: false,
        mutationFn: ({ file, signal }: UploadAvatarMutationVariables): Promise<Rsp.Users.AvatarUploadResponse> =>
          auth.runProtected(
            (options) => client.users.uploadAvatar(file, options),
            { signal },
            generation,
          ),
        onSuccess: (response: Rsp.Users.AvatarUploadResponse) => {
          if (!auth.isAuthenticatedAt(generation)) return;
          queryClient.setQueryData<Rsp.Users.UserAccount | undefined>(keys.me, (previous) =>
            previous ? { ...previous, avatarUrl: response.avatarUrl } : previous,
          );
          void queryClient.invalidateQueries({ queryKey: keys.avatar, exact: true, refetchType: 'all' });
        },
      };
    },
    /** 删除私有头像成功后立即置空当前代次 avatarUrl 与头像内存缓存。 */
    deleteAvatar() {
      const generation = auth.getSessionGeneration();
      const keys = createServerQueryKeys(scope, generation);
      return {
        mutationKey: keys.deleteAvatar,
        retry: false,
        mutationFn: (variables?: DeleteAvatarMutationVariables): Promise<null> =>
          auth.runProtected(
            (options) => client.users.deleteAvatar(options),
            { signal: variables?.signal },
            generation,
          ),
        onSuccess: () => {
          if (!auth.isAuthenticatedAt(generation)) return;
          queryClient.setQueryData<Rsp.Users.UserAccount | undefined>(keys.me, (previous) =>
            previous ? { ...previous, avatarUrl: null } : previous,
          );
          queryClient.setQueryData(keys.avatar, null);
        },
      };
    },
    /** 修改用户名；关闭自动重试，由页面层在确认改名后执行会话撤销。 */
    changeUsername() {
      const generation = auth.getSessionGeneration();
      const keys = createServerQueryKeys(scope, generation);
      return {
        mutationKey: keys.changeUsername,
        retry: false,
        mutationFn: ({ payload, signal }: ChangeUsernameMutationVariables): Promise<Rsp.Users.UserAccount> =>
          auth.runProtected(
            (options) => client.users.changeUsername(payload, options),
            { signal },
            generation,
          ),
      };
    },
    /** 修改登录密码；关闭自动重试，由页面层在成功后执行会话撤销。 */
    changePassword() {
      const generation = auth.getSessionGeneration();
      const keys = createServerQueryKeys(scope, generation);
      return {
        mutationKey: keys.changePassword,
        retry: false,
        mutationFn: ({ payload, signal }: ChangePasswordMutationVariables): Promise<null> =>
          auth.runProtected(
            (options) => client.users.changePassword(payload, options),
            { signal },
            generation,
          ),
      };
    },
  };
}
