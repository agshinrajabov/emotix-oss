// Wireframe Design System Tokens
// Clean, professional Miro-style wireframe aesthetic

export const WF_COLORS = {
  bg: '#FFFFFF',
  canvas: '#FAFAFA',
  fill: '#FFFFFF',
  border: '#E0E0E0',
  borderLight: '#EEEEEE',
  text: '#888888',
  placeholder: '#F0F0F0',
  accent: '#333333',
  textDark: '#1A1A1A',
  textMedium: '#666666',
  textLight: '#AAAAAA',
  inputBorder: '#CCCCCC',
  buttonFill: '#333333',
  buttonText: '#FFFFFF',
  buttonOutline: '#333333',
  imageX: '#CCCCCC',
} as const;

export const WF_SPACING = {
  gap: 16,
  padding: 24,
  sectionGap: 20,
  componentPadding: 16,
  pagePadding: 32,
} as const;

export const WF_RADIUS = 4;

export const WF_FONT = {
  family: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  sizeXs: 11,
  sizeSm: 13,
  sizeMd: 15,
  sizeLg: 18,
  sizeXl: 24,
  sizeHero: 32,
  weightNormal: 400,
  weightMedium: 500,
  weightBold: 600,
  weightHeavy: 700,
} as const;

// Device dimensions — realistic proportions, much larger for readability
export const WF_DEVICES = {
  mobile: { width: 390, aspectRatio: 390 / 844, label: 'Mobile' },
  tablet: { width: 600, aspectRatio: 3 / 4, label: 'Tablet' },
  desktop: { width: 960, aspectRatio: 16 / 10, label: 'Desktop' },
} as const;

export type DeviceType = keyof typeof WF_DEVICES;

export function getDeviceDimensions(deviceType: DeviceType) {
  const device = WF_DEVICES[deviceType] || WF_DEVICES.mobile;
  const height = Math.round(device.width / device.aspectRatio);
  return { width: device.width, height };
}
