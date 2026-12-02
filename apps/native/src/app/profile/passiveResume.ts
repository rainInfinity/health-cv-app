/** 维护从健康资料编辑页补全返回功能页后的一次性无扰开启待续接标记，按认证代次隔离。 */

let pendingPassiveResumeGeneration: number | null = null

/** 登记当前认证代次的一次性无扰开启续接意图。 */
export function schedulePassiveEnableResume(generation: number): void {
  pendingPassiveResumeGeneration = generation
}

/** 若存在匹配当前认证代次的待续接标记，则原子消费并返回 true。 */
export function consumePassiveEnableResume(currentGeneration: number): boolean {
  if (pendingPassiveResumeGeneration === null) return false
  const matched = pendingPassiveResumeGeneration === currentGeneration
  pendingPassiveResumeGeneration = null
  return matched
}

/** 清除尚未消费的无扰续接标记。 */
export function clearPassiveEnableResume(): void {
  pendingPassiveResumeGeneration = null
}
