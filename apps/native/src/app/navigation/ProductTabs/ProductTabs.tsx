/** 提供健康、功能、趋势和我的四个底部入口。 */

import { useEffect } from 'react'
import { useStore } from '@nanostores/react'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { useIsFocused, useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { Image, Pressable, Text, View } from 'react-native'
import { ProductTabIcon } from '@/shared/graphics'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from 'styled-components/native'
import { feedbackMessages } from '@/app/i18n/feedbackMessages'
import { requestAcquisitionLeave } from '@/app/navigation/acquisitionNavigationGuard'
import { requestRPPGLeave } from '@/app/navigation/rppgNavigationGuard'
import { productNavigationMessages } from '@/app/i18n/productNavigationMessages'
import type { ProductTabParamList, RootStackParamList } from '@/app/navigation/types'
import { OPERATION_PHOTOS } from '@/app/measurement/operationPhotos'
import { useHealthProfileCompleteness } from '@/app/profile/useHealthProfileCompleteness'
import { useAppServices } from '@/app/providers/AppProviders'
import { useFeedback } from '@/shared/components/FeedbackHost'
import { HomeScreen } from '@/pages/home/HomeScreen'
import { FeaturesScreen } from '@/pages/features/FeaturesScreen'
import { HistoryScreen } from '@/pages/history/HistoryScreen'
import { UserScreen } from '@/pages/user/UserScreen'
import { HealthProfileGuideDialogContent } from '@/pages/user/profile/HealthProfileDialogContent'
import { profileMessages } from '@/pages/user/profileMessages'

const Tab = createBottomTabNavigator<ProductTabParamList>()
const CARD_PHOTO_SOURCES = Object.values(OPERATION_PHOTOS).map((photos) => photos.card)

/** 记录进程内已弹出过健康资料首次完善引导的认证代次；退出或换号产生新代次自然复位。 */
const promptedGuideGenerations = new Set<number>()

/** 产品页共享同一 Tab 容器，保留筛选、首次完善引导及既有采集资源交接。 */
export function ProductTabs() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const labels = useStore(productNavigationMessages)
  const isFocused = useIsFocused()
  const rootNavigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>()
  const services = useAppServices()
  const { showModal } = useFeedback()
  const { isAuthenticated, sessionGeneration, completeness } = useHealthProfileCompleteness()

  useEffect(() => {
    if (
      !isFocused ||
      !isAuthenticated ||
      sessionGeneration == null ||
      completeness == null ||
      completeness.isComplete
    ) {
      return
    }
    if (promptedGuideGenerations.has(sessionGeneration)) return

    // 延后到路由切换完成之后再弹出，避免被返回主界面时的全局导航监听关闭。
    let cancelled = false
    const timer = setTimeout(() => {
      if (cancelled) return
      if (!services?.auth.isAuthenticatedAt(sessionGeneration)) return
      if (promptedGuideGenerations.has(sessionGeneration)) return
      promptedGuideGenerations.add(sessionGeneration)

      const messages = profileMessages.get()
      const shared = feedbackMessages.get()
      showModal({
        title: messages.guideModalTitle,
        content: <HealthProfileGuideDialogContent completeness={completeness} />,
        closeLabel: shared.dismiss,
        actions: [
          {
            label: messages.guideModalPrimary,
            primary: true,
            onPress: () => rootNavigation.navigate('ProfileHealth', { flow: { mode: 'guide' } }),
          },
          {
            label: messages.guideModalSecondary,
          },
        ],
      })
    }, 0)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [completeness, isAuthenticated, isFocused, rootNavigation, services, sessionGeneration, showModal])

  return (
    <Tab.Navigator
      initialRouteName="Home"
      // React 预挂载不等于原生视图已布局；保留页面以提前处理安全区和尺寸。
      detachInactiveScreens={false}
      layout={({ children }) => (
        <View style={{ flex: 1 }}>
          <View
            pointerEvents="none"
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
          >
            {/* 原生 Image 在附着时解码；SVG Image 要到首次绘制才加载，二者共用图片缓存。 */}
            {CARD_PHOTO_SOURCES.map((source) => (
              <Image key={source} source={source} resizeMethod="none" fadeDuration={0} style={{ width: 1, height: 1 }} />
            ))}
          </View>
          {children}
        </View>
      )}
      screenOptions={{
        headerShown: false,
        // 取消平台按压波纹；选中色仍表示当前页面。
        tabBarButton: ({
          href: _href,
          ref: _ref,
          android_ripple: _androidRipple,
          hoverEffect: _hoverEffect,
          pressOpacity: _pressOpacity,
          ...buttonProps
        }) => <Pressable {...buttonProps} />,
        tabBarActiveTintColor: theme.colors.brand.primary,
        tabBarInactiveTintColor: theme.colors.text.muted,
        tabBarLabelVisibilityMode: 'labeled',
        tabBarLabelPosition: 'below-icon',
        tabBarLabel: ({ focused, children }) => (
          <Text
            style={{
              color: focused ? theme.colors.brand.primary : theme.colors.text.muted,
              fontSize: theme.typography.roles.caption.fontSize,
              fontWeight: focused ? theme.typography.weight.semibold : theme.typography.weight.regular,
            }}
          >
            {children}
          </Text>
        ),
        tabBarStyle: {
          backgroundColor: theme.colors.surface.default,
          borderTopColor: theme.colors.border.default,
          height: theme.icon.touchTarget + theme.spacing.md + insets.bottom,
        },
        tabBarLabelStyle: { fontSize: theme.typography.roles.caption.fontSize },
      }}
      screenListeners={({ route, navigation }) => ({
        tabPress: (event) => {
          if (requestRPPGLeave(() => navigation.navigate(route.name))) {
            event.preventDefault()
            return
          }
          if (requestAcquisitionLeave(() => navigation.navigate(route.name))) {
            event.preventDefault()
          }
        },
      })}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          lazy: false,
          title: labels.health,
          tabBarIcon: ({ color, focused }) => (
            <ProductTabIcon kind="home" selected={focused} color={color} size={theme.icon.default} />
          ),
        }}
      />
      <Tab.Screen
        name="Features"
        component={FeaturesScreen}
        options={{
          lazy: false,
          title: labels.features,
          tabBarIcon: ({ color, focused }) => (
            <ProductTabIcon kind="features" selected={focused} color={color} size={theme.icon.default} />
          ),
        }}
      />
      <Tab.Screen
        name="History"
        component={HistoryScreen}
        options={{
          title: labels.history,
          tabBarIcon: ({ color, focused }) => (
            <ProductTabIcon kind="history" selected={focused} color={color} size={theme.icon.default} />
          ),
        }}
      />
      <Tab.Screen
        name="User"
        component={UserScreen}
        options={{
          lazy: false,
          title: labels.user,
          tabBarIcon: ({ color, focused }) => (
            <ProductTabIcon kind="user" selected={focused} color={color} size={theme.icon.default} />
          ),
        }}
      />
    </Tab.Navigator>
  )
}
