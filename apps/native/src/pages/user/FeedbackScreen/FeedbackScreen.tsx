/** 提供带分类选择、可选联系邮箱与可折叠分页历史反馈的原生意见反馈页面。 */

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  ScrollView,
  type TextInput,
} from 'react-native'
import { useStore } from '@nanostores/react'
import { useNavigation } from '@react-navigation/native'
import type { StackNavigationProp } from '@react-navigation/stack'
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg'
import { useTheme } from 'styled-components/native'
import { getCloudSyncClient } from '@health-cv-app/cloud-sync'
import type { Req } from '@health-cv-app/cloud-client'

import appConfig from '../../../../app.json'
import { useAuthState } from '@/app/auth/useAuthState'
import type { RootStackParamList } from '@/app/navigation/types'
import { useAppServices } from '@/app/providers/AppProviders'
import { ActionButton } from '@/shared/components/ActionButton'
import { AppText } from '@/shared/components/AppText'
import { useFeedback } from '@/shared/components/FeedbackHost'
import { LoadingIndicator } from '@/shared/components/LoadingIndicator'
import { UI_MOTION, useReducedMotion } from '@/shared/motion'

import { feedbackScreenMessages } from './feedbackMessages'
import {
  DEFAULT_FEEDBACK_CATEGORY,
  FEEDBACK_CATEGORIES,
  formatFeedbackTimestamp,
  isValidFeedbackEmail,
  mapFeedbackSubmitError,
  MAX_CONTACT_LENGTH,
  MAX_FEEDBACK_LENGTH,
  validateFeedbackForm,
} from './feedbackValidation'
import {
  BackButton,
  CategoryOption,
  CategoryRow,
  ContentTextarea,
  CounterOverlay,
  EmailInputField,
  FieldSection,
  FlatGroup,
  FlatSection,
  HistoryChevronWrap,
  HistoryFooterStatus,
  HistoryIconBadge,
  HistoryPanel,
  HistoryRetryButton,
  HistoryStateBox,
  HistoryToggleButton,
  HistoryToggleCopy,
  HistoryToggleState,
  LoadMoreButton,
  PageBody,
  ReplyBox,
  ReplyHead,
  ScreenSurface,
  SectionHead,
  StatusPill,
  SubmitButtonWrap,
  SubmitFooter,
  TextareaWrap,
  ThreadAuthor,
  ThreadHead,
  ThreadItem,
  TopBar,
  TopBarSpacer,
  TopGlowOverlay,
  UserBadge,
} from './styles'
import { useFeedbackHistory } from './useFeedbackHistory'

/** 优先读取原生 clientMetadata 中的 app.version，不可用时回退 app.json 版本号。 */
async function resolveClientAppVersion(): Promise<string | null> {
  try {
    const metadata = await getCloudSyncClient().collectClientMetadata()
    const nativeVersion = typeof metadata?.app?.version === 'string' ? metadata.app.version.trim() : ''
    if (nativeVersion.length > 0) {
      return nativeVersion
    }
  } catch {
    // 原生元信息不可用时回退到打包配置中的版本号，不阻断反馈提交。
  }
  const fallback = typeof appConfig?.expo?.version === 'string' ? appConfig.expo.version.trim() : ''
  return fallback.length > 0 ? fallback : null
}

/** 渲染顶部轻微浅青过渡底纹，与设计稿平铺子页保持一致。 */
function TopSubtleGlow() {
  const theme = useTheme()
  return (
    <TopGlowOverlay pointerEvents="none" accessible={false}>
      <Svg width="100%" height="100%" viewBox="0 0 100 148" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="feedbackTopGlow" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={theme.colors.brand.subtle} stopOpacity="0.55" />
            <Stop offset="1" stopColor={theme.colors.surface.canvas} stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="148" fill="url(#feedbackTopGlow)" />
      </Svg>
    </TopGlowOverlay>
  )
}

/** 渲染气泡留言线性图标。 */
function MessageBubbleIcon() {
  const theme = useTheme()
  return (
    <Svg
      width={17}
      height={17}
      viewBox="0 0 24 24"
      fill="none"
      stroke={theme.colors.brand.action}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={false}
    >
      <Path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" />
      <Path d="M8 9h8M8 13h5" />
    </Svg>
  )
}

/** 渲染历史反馈折叠展开箭头图标。 */
function ChevronDownIcon() {
  const theme = useTheme()
  return (
    <Svg
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill="none"
      stroke={theme.colors.brand.action}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={false}
    >
      <Path d="m6 9 6 6 6-6" />
    </Svg>
  )
}

/** 渲染意见反馈页：顶部可折叠评论回复式历史反馈与下方分类／邮箱／正文表单。 */
export function FeedbackScreen() {
  const theme = useTheme()
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>()
  const services = useAppServices()
  const auth = useAuthState()
  const messages = useStore(feedbackScreenMessages)
  const { showToast } = useFeedback()
  const history = useFeedbackHistory()
  const reducedMotion = useReducedMotion()
  const chevronProgress = useRef(new Animated.Value(history.expanded ? 1 : 0)).current
  const panelOpacity = useRef(new Animated.Value(history.expanded ? 1 : 0)).current
  const panelTranslateY = useRef(new Animated.Value(history.expanded ? 0 : -6)).current

  useEffect(() => {
    const target = history.expanded ? 1 : 0
    if (reducedMotion) {
      chevronProgress.setValue(target)
      panelOpacity.setValue(target)
      panelTranslateY.setValue(0)
      return
    }
    const animations: Animated.CompositeAnimation[] = [
      Animated.timing(chevronProgress, {
        toValue: target,
        duration: UI_MOTION.chevronRotateMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]
    if (history.expanded) {
      panelOpacity.setValue(0)
      panelTranslateY.setValue(-6)
      animations.push(
        Animated.timing(panelOpacity, {
          toValue: 1,
          duration: UI_MOTION.contentFadeMs,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(panelTranslateY, {
          toValue: 0,
          duration: UI_MOTION.contentFadeMs,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      )
    }
    const anim = Animated.parallel(animations)
    anim.start()
    return () => anim.stop()
  }, [history.expanded, reducedMotion, chevronProgress, panelOpacity, panelTranslateY])

  const chevronRotate = chevronProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '180deg'],
  })

  const [category, setCategory] = useState<Req.Feedbacks.FeedbackCategory>(DEFAULT_FEEDBACK_CATEGORY)
  const [contact, setContact] = useState('')
  const [content, setContent] = useState('')
  const [emailFocused, setEmailFocused] = useState(false)
  const [contentFocused, setContentFocused] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const submitLockRef = useRef(false)
  const mountedRef = useRef(true)
  const pageScrollRef = useRef<ScrollView | null>(null)
  const historyScrollRef = useRef<ScrollView | null>(null)
  const emailInputRef = useRef<TextInput | null>(null)
  const contentInputRef = useRef<TextInput | null>(null)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const emailInvalid = !isValidFeedbackEmail(contact)
  const categoryLabels: Record<Req.Feedbacks.FeedbackCategory, string> = {
    suggestion: messages.categorySuggestion,
    problem: messages.categoryProblem,
    other: messages.categoryOther,
  }

  /** 触底检测：在历史反馈内部滚动接近底部时自动请求下一页。 */
  const handleHistoryScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, layoutMeasurement, contentSize } = event.nativeEvent
      if (contentOffset.y <= 0) return
      if (contentOffset.y + layoutMeasurement.height >= contentSize.height - 24) {
        history.loadMore()
      }
    },
    [history],
  )

  /** 校验表单并向服务端提交反馈，成功后清空表单并置顶展示新记录。 */
  const handleSubmit = useCallback(async () => {
    if (submitLockRef.current) return
    const validation = validateFeedbackForm({ category, contact, content })
    if (!validation.valid) {
      if (validation.field === 'contact') {
        emailInputRef.current?.focus()
        showToast({ tone: 'error', message: messages.invalidEmailToast })
      } else {
        contentInputRef.current?.focus()
        showToast({ tone: 'error', message: messages.emptyContentToast })
      }
      return
    }
    if (services == null || auth.status !== 'authenticated') {
      showToast({ tone: 'error', message: messages.errorUnauthenticated })
      return
    }

    Keyboard.dismiss()
    submitLockRef.current = true
    setSubmitting(true)
    const generation = services.auth.getSessionGeneration()
    try {
      const appVersion = await resolveClientAppVersion()
      if (!mountedRef.current || !services.auth.isAuthenticatedAt(generation)) {
        return
      }
      const mutationOptions = services.queries.createFeedback()
      const mutation = services.queryClient.getMutationCache().build(
        services.queryClient,
        mutationOptions,
      )
      const created = await mutation.execute({
        payload: {
          category: validation.payload.category,
          content: validation.payload.content,
          contact: validation.payload.contact,
          appVersion,
        },
      })
      if (!mountedRef.current || !services.auth.isAuthenticatedAt(generation)) {
        return
      }
      history.prependCreated(created)
      if (history.expanded) {
        historyScrollRef.current?.scrollTo({ y: 0, animated: false })
      }
      setCategory(DEFAULT_FEEDBACK_CATEGORY)
      setContact('')
      setContent('')
      showToast({ tone: 'success', message: messages.submitSuccessToast })
    } catch (error) {
      if (!mountedRef.current) return
      const errorKey = mapFeedbackSubmitError(error)
      const errorMessage =
        errorKey === 'invalidInput'
          ? messages.errorInvalidInput
          : errorKey === 'rateLimited'
            ? messages.errorRateLimited
            : errorKey === 'network'
              ? messages.errorNetwork
              : errorKey === 'unauthenticated'
                ? messages.errorUnauthenticated
                : messages.errorGeneric
      showToast({ tone: 'error', message: errorMessage })
    } finally {
      submitLockRef.current = false
      if (mountedRef.current) {
        setSubmitting(false)
      }
    }
  }, [auth.status, category, contact, content, history, messages, services, showToast])

  const historyCountLabel = history.hasLoaded
    ? history.total && history.total > 0
      ? messages.historyCount({ count: history.total })
      : messages.historyNoRecord
    : history.items.length > 0
      ? messages.historyCount({ count: history.items.length })
      : null

  const remainingCount = history.total != null
    ? Math.max(0, history.total - history.items.length)
    : 0

  return (
    <ScreenSurface edges={['top', 'left', 'right', 'bottom']}>
      <TopSubtleGlow />
      <TopBar>
        <BackButton
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel={messages.back}
          style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
        >
          <Svg
            width={24}
            height={24}
            viewBox="0 0 24 24"
            fill="none"
            stroke={theme.colors.brand.action}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            accessible={false}
          >
            <Path d="m15 18-6-6 6-6" />
          </Svg>
        </BackButton>
        <AppText
          style={{ fontSize: 18, lineHeight: 26, fontWeight: '600' }}
          accessibilityRole="header"
        >
          {messages.title}
        </AppText>
        <TopBarSpacer accessible={false} />
      </TopBar>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          ref={pageScrollRef}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
          showsVerticalScrollIndicator={false}
        >
          <PageBody>
            <FlatGroup>
              <FlatSection>
                <HistoryToggleButton
                  onPress={history.toggleExpanded}
                  accessibilityRole="button"
                  accessibilityLabel={messages.historyTitle}
                  accessibilityState={{ expanded: history.expanded }}
                  style={({ pressed }) => (pressed ? { opacity: 0.72 } : undefined)}
                >
                  <HistoryIconBadge accessible={false}>
                    <MessageBubbleIcon />
                  </HistoryIconBadge>
                  <HistoryToggleCopy>
                    <AppText style={{ fontSize: 15, lineHeight: 22, fontWeight: '500' }}>
                      {messages.historyTitle}
                    </AppText>
                    {historyCountLabel != null && (
                      <AppText
                        variant="caption"
                        tone="muted"
                        style={{ fontVariant: ['tabular-nums'] }}
                      >
                        {historyCountLabel}
                      </AppText>
                    )}
                  </HistoryToggleCopy>
                  <HistoryToggleState>
                    <AppText
                      style={{
                        fontSize: 13,
                        lineHeight: 18,
                        fontWeight: '500',
                        color: theme.colors.brand.action,
                      }}
                    >
                      {history.expanded ? messages.collapse : messages.expand}
                    </AppText>
                    <HistoryChevronWrap style={{ transform: [{ rotate: chevronRotate }] }} accessible={false}>
                      <ChevronDownIcon />
                    </HistoryChevronWrap>
                  </HistoryToggleState>
                </HistoryToggleButton>

                {history.expanded && (
                  <HistoryPanel
                    style={{
                      opacity: panelOpacity,
                      transform: [{ translateY: panelTranslateY }],
                    }}
                  >
                    <ScrollView
                      ref={historyScrollRef}
                      nestedScrollEnabled
                      onScroll={handleHistoryScroll}
                      scrollEventThrottle={100}
                      style={{ minHeight: 220, maxHeight: 280 }}
                      contentContainerStyle={{
                        paddingTop: 4,
                        paddingHorizontal: 20,
                        paddingBottom: 10,
                        flexGrow: 1,
                      }}
                    >
                      {history.loading && !history.hasLoaded ? (
                        <HistoryStateBox>
                          <LoadingIndicator size={24} />
                        </HistoryStateBox>
                      ) : history.error && !history.hasLoaded ? (
                        <HistoryStateBox>
                          <AppText
                            style={{
                              fontSize: 13,
                              lineHeight: 20,
                              color: theme.colors.text.muted,
                              textAlign: 'center',
                            }}
                          >
                            {messages.historyLoadFailed}
                          </AppText>
                          <HistoryRetryButton
                            onPress={history.retry}
                            accessibilityRole="button"
                            accessibilityLabel={messages.historyRetry}
                          >
                            <AppText
                              style={{
                                fontSize: 13,
                                lineHeight: 18,
                                fontWeight: '500',
                                color: theme.colors.brand.action,
                              }}
                            >
                              {messages.historyRetry}
                            </AppText>
                          </HistoryRetryButton>
                        </HistoryStateBox>
                      ) : history.items.length === 0 ? (
                        <HistoryStateBox>
                          <AppText
                            style={{
                              fontSize: 13,
                              lineHeight: 20,
                              color: theme.colors.text.muted,
                              textAlign: 'center',
                            }}
                          >
                            {messages.historyEmpty}
                          </AppText>
                        </HistoryStateBox>
                      ) : (
                        <>
                          {history.items.map((item, index) => {
                            const hasReply = Boolean(item.reply && item.reply.content)
                            return (
                              <ThreadItem key={item.feedbackId} $first={index === 0}>
                                <ThreadHead>
                                  <ThreadAuthor>
                                    <UserBadge accessible={false}>
                                      <AppText
                                        style={{
                                          fontSize: 11,
                                          lineHeight: 14,
                                          fontWeight: '600',
                                          color: theme.colors.brand.action,
                                        }}
                                      >
                                        {messages.meBadge}
                                      </AppText>
                                    </UserBadge>
                                    <AppText
                                      variant="caption"
                                      tone="muted"
                                      style={{ fontVariant: ['tabular-nums'] }}
                                    >
                                      {formatFeedbackTimestamp(item.createdAt)}
                                    </AppText>
                                  </ThreadAuthor>
                                  <StatusPill $replied={hasReply}>
                                    <AppText
                                      style={{
                                        fontSize: 11,
                                        lineHeight: 16,
                                        fontWeight: '500',
                                        color: hasReply
                                          ? theme.colors.brand.action
                                          : theme.colors.text.secondary,
                                      }}
                                    >
                                      {hasReply ? messages.statusReplied : messages.statusPending}
                                    </AppText>
                                  </StatusPill>
                                </ThreadHead>

                                <AppText
                                  style={{
                                    marginTop: 8,
                                    fontSize: 14,
                                    lineHeight: 21,
                                    color: theme.colors.text.primary,
                                  }}
                                >
                                  {item.content}
                                </AppText>

                                {hasReply && item.reply != null && (
                                  <ReplyBox accessibilityLabel={messages.officialReplyLabel}>
                                    <ReplyHead>
                                      <AppText
                                        style={{
                                          fontSize: 12,
                                          lineHeight: 18,
                                          fontWeight: '600',
                                          color: theme.colors.brand.action,
                                        }}
                                      >
                                        {messages.officialTeam}
                                      </AppText>
                                      <AppText
                                        style={{
                                          fontSize: 11,
                                          lineHeight: 16,
                                          color: theme.colors.text.muted,
                                          fontVariant: ['tabular-nums'],
                                        }}
                                      >
                                        {formatFeedbackTimestamp(item.reply.repliedAt)}
                                      </AppText>
                                    </ReplyHead>
                                    <AppText
                                      style={{
                                        marginTop: 4,
                                        fontSize: 13,
                                        lineHeight: 20,
                                        color: theme.colors.text.secondary,
                                      }}
                                    >
                                      {item.reply.content}
                                    </AppText>
                                  </ReplyBox>
                                )}
                              </ThreadItem>
                            )
                          })}

                          {history.loadingMore ? (
                            <HistoryFooterStatus>
                              <LoadingIndicator size={16} />
                              <AppText variant="caption" tone="muted">
                                {messages.loadingMore}
                              </AppText>
                            </HistoryFooterStatus>
                          ) : history.error ? (
                            <LoadMoreButton
                              onPress={history.retry}
                              accessibilityRole="button"
                              accessibilityLabel={messages.loadMoreFailed}
                            >
                              <AppText
                                style={{
                                  fontSize: 12,
                                  lineHeight: 18,
                                  fontWeight: '500',
                                  color: theme.colors.brand.action,
                                }}
                              >
                                {messages.loadMoreFailed}
                              </AppText>
                            </LoadMoreButton>
                          ) : remainingCount > 0 ? (
                            <LoadMoreButton
                              onPress={history.loadMore}
                              accessibilityRole="button"
                              accessibilityLabel={messages.loadMore({ count: remainingCount })}
                            >
                              <AppText
                                style={{
                                  fontSize: 12,
                                  lineHeight: 18,
                                  fontWeight: '500',
                                  color: theme.colors.brand.action,
                                }}
                              >
                                {messages.loadMore({ count: remainingCount })}
                              </AppText>
                            </LoadMoreButton>
                          ) : (
                            <HistoryFooterStatus>
                              <AppText variant="caption" tone="muted">
                                {messages.allLoaded}
                              </AppText>
                            </HistoryFooterStatus>
                          )}
                        </>
                      )}
                    </ScrollView>
                  </HistoryPanel>
                )}
              </FlatSection>
            </FlatGroup>

            <FlatGroup>
              <SectionHead>
                <AppText
                  style={{
                    fontSize: 13,
                    lineHeight: 18,
                    fontWeight: '500',
                    color: theme.colors.text.muted,
                  }}
                >
                  {messages.categoryTitle}
                </AppText>
              </SectionHead>
              <FieldSection>
                <CategoryRow accessibilityRole="radiogroup" accessibilityLabel={messages.categoryTitle}>
                  {FEEDBACK_CATEGORIES.map((item) => {
                    const selected = item === category
                    return (
                      <CategoryOption
                        key={item}
                        $selected={selected}
                        disabled={submitting}
                        onPress={() => setCategory(item)}
                        accessibilityRole="radio"
                        accessibilityLabel={categoryLabels[item]}
                        accessibilityState={{ checked: selected, disabled: submitting }}
                      >
                        <AppText
                          style={{
                            fontSize: 13,
                            lineHeight: 18,
                            fontWeight: selected ? '600' : '500',
                            color: selected
                              ? theme.colors.brand.action
                              : theme.colors.text.secondary,
                          }}
                        >
                          {categoryLabels[item]}
                        </AppText>
                      </CategoryOption>
                    )
                  })}
                </CategoryRow>
              </FieldSection>
            </FlatGroup>

            <FlatGroup>
              <SectionHead>
                <AppText
                  style={{
                    fontSize: 13,
                    lineHeight: 18,
                    fontWeight: '500',
                    color: theme.colors.text.muted,
                  }}
                >
                  {messages.contactTitle}
                </AppText>
                {emailInvalid && (
                  <AppText
                    style={{
                      fontSize: 12,
                      lineHeight: 18,
                      color: theme.colors.feedback.error,
                    }}
                    accessibilityRole="alert"
                  >
                    {messages.invalidEmailTip}
                  </AppText>
                )}
              </SectionHead>
              <FieldSection>
                <EmailInputField
                  ref={emailInputRef}
                  value={contact}
                  onChangeText={setContact}
                  onFocus={() => setEmailFocused(true)}
                  onBlur={() => setEmailFocused(false)}
                  $focused={emailFocused}
                  $invalid={emailInvalid}
                  editable={!submitting}
                  maxLength={MAX_CONTACT_LENGTH}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="next"
                  onSubmitEditing={() => contentInputRef.current?.focus()}
                  placeholder={messages.contactPlaceholder}
                  placeholderTextColor={theme.colors.text.muted}
                  accessibilityLabel={messages.contactTitle}
                />
              </FieldSection>
            </FlatGroup>

            <FlatGroup>
              <SectionHead>
                <AppText
                  style={{
                    fontSize: 13,
                    lineHeight: 18,
                    fontWeight: '500',
                    color: theme.colors.text.muted,
                  }}
                >
                  {messages.contentTitle}
                </AppText>
              </SectionHead>
              <FieldSection>
                <TextareaWrap $focused={contentFocused}>
                  <ContentTextarea
                    ref={contentInputRef}
                    value={content}
                    onChangeText={setContent}
                    onFocus={() => {
                      setContentFocused(true)
                      setTimeout(() => {
                        pageScrollRef.current?.scrollToEnd({ animated: true })
                      }, 120)
                    }}
                    onBlur={() => setContentFocused(false)}
                    editable={!submitting}
                    multiline
                    textAlignVertical="top"
                    maxLength={MAX_FEEDBACK_LENGTH}
                    placeholder={messages.contentPlaceholder}
                    placeholderTextColor={theme.colors.text.muted}
                    accessibilityLabel={messages.contentTitle}
                  />
                  <CounterOverlay pointerEvents="none">
                    <AppText
                      variant="caption"
                      tone="muted"
                      style={{ fontVariant: ['tabular-nums'] }}
                    >
                      {`${content.length}/${MAX_FEEDBACK_LENGTH}`}
                    </AppText>
                  </CounterOverlay>
                </TextareaWrap>
              </FieldSection>
            </FlatGroup>

            <SubmitFooter>
              <SubmitButtonWrap>
                <ActionButton
                  label={messages.submit}
                  loading={submitting}
                  disabled={submitting}
                  onPress={() => void handleSubmit()}
                />
              </SubmitButtonWrap>
            </SubmitFooter>
          </PageBody>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenSurface>
  )
}
