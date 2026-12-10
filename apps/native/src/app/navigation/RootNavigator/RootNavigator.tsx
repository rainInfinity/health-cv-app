/** 提供单一根导航容器、产品 Tab、真实账号路由和静态启动流程。 */

import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native'
import {
  createStackNavigator,
  type StackCardInterpolatedStyle,
  type StackCardInterpolationProps,
  type StackNavigationOptions,
  type StackScreenProps,
} from '@react-navigation/stack'
import { useMemo, useRef } from 'react'
import { Animated, Easing } from 'react-native'
import { useStore } from '@nanostores/react'

import { navigationMessages } from '@/app/i18n/navigationMessages'
import { appLinking } from '@/app/navigation/linking'
import type { RootStackParamList } from '@/app/navigation/types'
import { ProductTabs } from '@/app/navigation/ProductTabs'
import { OnboardingScreen } from '@/pages/home/OnboardingScreen'
import { StartupScreen } from '@/pages/home/StartupScreen'
import { MeasurementGuideScreen } from '@/pages/measurement/MeasurementGuide'
import { FaceMeasurementScreen } from '@/pages/measurement/FaceMeasurement'
import { FingertipMeasurementScreen } from '@/pages/measurement/FingertipMeasurement'
import { FingertipResultsScreen } from '@/pages/measurement/FingertipResults'
import { BloodPressureMeasurementScreen } from '@/pages/measurement/BloodPressureMeasurement'
import { BloodPressureResultsScreen } from '@/pages/measurement/BloodPressureResults'
import { HistoryRecordsScreen } from '@/pages/history/HistoryRecordsScreen'
import { AboutPrivacyScreen } from '@/pages/user/AboutPrivacyScreen'
import { AboutScreen } from '@/pages/user/AboutScreen'
import { AboutTermsScreen } from '@/pages/user/AboutTermsScreen'
import { AuthScreen } from '@/pages/user/AuthScreen'
import { FeedbackScreen } from '@/pages/user/FeedbackScreen'
import { PermissionSettingsScreen } from '@/pages/user/PermissionSettingsScreen'
import { ProfileAccountScreen } from '@/pages/user/ProfileAccountScreen'
import { ProfileHealthScreen } from '@/pages/user/ProfileHealthScreen'
import { ProfileScreen } from '@/pages/user/ProfileScreen'
import { navigationTheme } from '@/shared/theme/navigationTheme'
import { useFeedback } from '@/shared/components/FeedbackHost'
import { UI_MOTION, useReducedMotion } from '@/shared/motion'
import { setUpdatesPresentationRoute } from '@/app/updates/presentation'
import { legalConsentController } from '@/app/legal'
import { LegalConsentHost } from '@/app/legal/LegalConsentHost'

const Stack = createStackNavigator<RootStackParamList>()

/** 与 design-demo 对齐的减速缓动曲线：轻快启动、柔和落位。 */
const PAGE_TRANSITION_EASING = Easing.bezier(0.22, 1, 0.36, 1)

/** 二级页与淡入页共用的时序配置（原生驱动 timing）。 */
const PAGE_TRANSITION_SPEC: StackNavigationOptions['transitionSpec'] = {
  open: {
    animation: 'timing',
    config: {
      duration: UI_MOTION.pagePushMs,
      easing: PAGE_TRANSITION_EASING,
    },
  },
  close: {
    animation: 'timing',
    config: {
      duration: UI_MOTION.pagePopMs,
      easing: PAGE_TRANSITION_EASING,
    },
  },
}

/** 常规二级页转场：跳转从右向左局部平移淡入，返回从左向右局部平移淡出，底页同步轻微衔接。 */
function partialSlideFadeInterpolator({
  current,
  next,
}: StackCardInterpolationProps): StackCardInterpolatedStyle {
  const translateFocused = current.progress.interpolate({
    inputRange: [0, 1],
    outputRange: [UI_MOTION.pageSlideOffsetDp, 0],
    extrapolate: 'clamp',
  })
  const opacityFocused = current.progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  })

  if (next == null) {
    return {
      cardStyle: {
        opacity: opacityFocused,
        transform: [{ translateX: translateFocused }],
      },
    }
  }

  const translateUnfocused = next.progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -UI_MOTION.pageUnderSlideOffsetDp],
    extrapolate: 'clamp',
  })
  const opacityUnfocused = next.progress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, UI_MOTION.pageUnderOpacity],
    extrapolate: 'clamp',
  })

  return {
    cardStyle: {
      opacity: Animated.multiply(opacityFocused, opacityUnfocused),
      transform: [{ translateX: translateFocused }, { translateX: translateUnfocused }],
    },
  }
}

/** 开屏进入首次引导或主界面时的纯淡入过渡。 */
function fadeCardInterpolator({ current }: StackCardInterpolationProps): StackCardInterpolatedStyle {
  return {
    cardStyle: {
      opacity: current.progress.interpolate({
        inputRange: [0, 1],
        outputRange: [0, 1],
        extrapolate: 'clamp',
      }),
    },
  }
}

const DEFAULT_STACK_SCREEN_OPTIONS: StackNavigationOptions = {
  headerShown: false,
  gestureEnabled: false,
  cardOverlayEnabled: false,
  cardShadowEnabled: false,
  transitionSpec: PAGE_TRANSITION_SPEC,
  cardStyleInterpolator: partialSlideFadeInterpolator,
}

const REDUCED_MOTION_STACK_SCREEN_OPTIONS: StackNavigationOptions = {
  headerShown: false,
  gestureEnabled: false,
  cardOverlayEnabled: false,
  cardShadowEnabled: false,
  animation: 'none',
}

const STARTUP_SCREEN_OPTIONS: StackNavigationOptions = {
  headerShown: false,
  animation: 'none',
}

const FADE_SCREEN_OPTIONS: StackNavigationOptions = {
  headerShown: false,
  transitionSpec: PAGE_TRANSITION_SPEC,
  cardStyleInterpolator: fadeCardInterpolator,
}

const REDUCED_FADE_SCREEN_OPTIONS: StackNavigationOptions = {
  headerShown: false,
  animation: 'none',
}

/** 将登录路由中可选用户名传给共享的真实登录表单。 */
function LoginRouteScreen({ route }: StackScreenProps<RootStackParamList, 'Login'>) {
  return <AuthScreen mode="login" initialUsername={route.params?.username} />
}

/** 将注册路由中可选用户名传给共享的真实注册表单。 */
function RegisterRouteScreen({ route }: StackScreenProps<RootStackParamList, 'Register'>) {
  return <AuthScreen mode="register" initialUsername={route.params?.username} />
}

/** 以 Startup 为进程内首屏，并通过纯 JS 原生驱动栈稳定执行页面转场。 */
export function RootNavigator() {
  const messages = useStore(navigationMessages)
  const reducedMotion = useReducedMotion()
  const navigationRef = useNavigationContainerRef<RootStackParamList>()
  const previousRouteKey = useRef<string | undefined>(undefined)
  const { dismissModal } = useFeedback()
  const handleNavigationStateChange = () => {
    const currentRoute = navigationRef.getCurrentRoute()
    const routeKey = currentRoute?.key
    if (previousRouteKey.current != null && routeKey != null && previousRouteKey.current !== routeKey) {
      dismissModal({ immediate: true })
    }
    previousRouteKey.current = routeKey
    setUpdatesPresentationRoute(currentRoute?.name)
    legalConsentController.handleRouteChange(currentRoute?.name)
  }

  const stackScreenOptions = reducedMotion ? REDUCED_MOTION_STACK_SCREEN_OPTIONS : DEFAULT_STACK_SCREEN_OPTIONS
  const fadeOptions = reducedMotion ? REDUCED_FADE_SCREEN_OPTIONS : FADE_SCREEN_OPTIONS
  const loginOptions = useMemo(() => ({ title: messages.login, headerShown: false }), [messages.login])
  const registerOptions = useMemo(() => ({ title: messages.register, headerShown: false }), [messages.register])

  return (
    <>
      <NavigationContainer
        ref={navigationRef}
        linking={appLinking}
        theme={navigationTheme}
        onReady={() => {
          const currentRoute = navigationRef.getCurrentRoute()
          previousRouteKey.current = currentRoute?.key
          setUpdatesPresentationRoute(currentRoute?.name)
          legalConsentController.handleRouteChange(currentRoute?.name)
        }}
        onStateChange={handleNavigationStateChange}
      >
        <Stack.Navigator
          initialRouteName="Startup"
          detachInactiveScreens={false}
          screenOptions={stackScreenOptions}
        >
          <Stack.Screen
            name="Startup"
            component={StartupScreen}
            options={STARTUP_SCREEN_OPTIONS}
          />
          <Stack.Screen
            name="Onboarding"
            component={OnboardingScreen}
            options={fadeOptions}
          />
          <Stack.Screen
            name="ProductTabs"
            component={ProductTabs}
            options={fadeOptions}
          />
          <Stack.Screen name="MeasurementGuide" component={MeasurementGuideScreen} />
          <Stack.Screen name="FaceMeasurement" component={FaceMeasurementScreen} />
          <Stack.Screen name="FingertipMeasurement" component={FingertipMeasurementScreen} />
          <Stack.Screen name="FingertipResults" component={FingertipResultsScreen} />
          <Stack.Screen name="BloodPressureMeasurement" component={BloodPressureMeasurementScreen} />
          <Stack.Screen name="BloodPressureResults" component={BloodPressureResultsScreen} />
          <Stack.Screen name="HistoryRecords" component={HistoryRecordsScreen} />
          <Stack.Screen name="Login" component={LoginRouteScreen} options={loginOptions} />
          <Stack.Screen name="Register" component={RegisterRouteScreen} options={registerOptions} />
          <Stack.Screen name="PermissionSettings" component={PermissionSettingsScreen} />
          <Stack.Screen name="Feedback" component={FeedbackScreen} />
          <Stack.Screen name="About" component={AboutScreen} />
          <Stack.Screen name="AboutTerms" component={AboutTermsScreen} />
          <Stack.Screen name="AboutPrivacy" component={AboutPrivacyScreen} />
          <Stack.Screen name="Profile" component={ProfileScreen} />
          <Stack.Screen name="ProfileAccount" component={ProfileAccountScreen} />
          <Stack.Screen name="ProfileHealth" component={ProfileHealthScreen} />
        </Stack.Navigator>
      </NavigationContainer>
      <LegalConsentHost navigationRef={navigationRef} />
    </>
  )
}
