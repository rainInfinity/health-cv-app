/** 实现普通渠道用户意见反馈的单次提交与分页查询方法。 */

import type { CloudRequestOptions } from '../index';
import type { HttpClient } from '../http/client';
import type { Req, Rsp } from '../types';

/** 将可选文本字段去首尾空白，空白或缺失值统一归一为 null。 */
function normalizeOptionalText(value: string | null | undefined): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** 仅保留反馈提交白名单字段并规范化空白文本，避免提交额外未知字段。 */
function pickCreateFeedbackPayload(payload: Req.Feedbacks.CreateFeedbackRequest): {
  category: Req.Feedbacks.FeedbackCategory;
  content: string;
  contact: string | null;
  appVersion: string | null;
} {
  return {
    category: payload.category,
    content: payload.content.trim(),
    contact: normalizeOptionalText(payload.contact),
    appVersion: normalizeOptionalText(payload.appVersion),
  };
}

/** 当前渠道用户意见反馈接口；不自动重试写入或连续拉取后续分页。 */
export interface FeedbacksApi {
  /** 提交一条意见反馈并返回服务端创建的反馈详情。 */
  create(
    payload: Req.Feedbacks.CreateFeedbackRequest,
    options?: CloudRequestOptions,
  ): Promise<Rsp.Feedbacks.FeedbackDetail>;
  /** 读取当前账号在当前渠道下的单页历史反馈列表。 */
  list(
    query?: Req.Feedbacks.FeedbackListParams,
    options?: CloudRequestOptions,
  ): Promise<Rsp.Feedbacks.FeedbackPage>;
}

/** 创建普通渠道用户意见反馈接口。 */
export function createFeedbacksApi(http: HttpClient): FeedbacksApi {
  return {
    create: (payload, options) =>
      http.request<Rsp.Feedbacks.FeedbackDetail>({
        method: 'POST',
        path: 'feedbacks',
        data: pickCreateFeedbackPayload(payload),
        requiresAccessToken: true,
        options,
      }),
    list: (query, options) =>
      http.request<Rsp.Feedbacks.FeedbackPage>({
        method: 'GET',
        path: 'feedbacks',
        params: {
          offset: query?.offset,
          limit: query?.limit,
        },
        requiresAccessToken: true,
        options,
      }),
  };
}
