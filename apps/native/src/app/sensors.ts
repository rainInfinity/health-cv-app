/** 组装按类型隔离的传感器客户端，供权限与硬件能力检查复用。 */

import {
  createSensorClient,
  type SensorClient,
  type SensorKind,
} from '@health-cv-app/acquisition'

/** 每种传感器各自绑定一个原生客户端。 */
export const sensorClients: Record<SensorKind, SensorClient> = {
  accelerometer: createSensorClient('accelerometer'),
  gyroscope: createSensorClient('gyroscope'),
  magnetometer: createSensorClient('magnetometer'),
  gravity: createSensorClient('gravity'),
}

