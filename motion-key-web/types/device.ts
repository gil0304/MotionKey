export type DeviceType = "ios" | "android" | "web";

export type TrustedDeviceDTO = {
  id: string;
  deviceName: string;
  deviceType: DeviceType;
  isActive: boolean;
  lastUsedAt: string | null;
  createdAt: string;
};

export type DeviceRegisterRequest = {
  deviceName: string;
  deviceType: DeviceType;
  publicKey: string;
  pushToken?: string;
};

export type DeviceRegisterResponse = {
  deviceId: string;
};

export type DeviceDeleteRequest = {
  deviceId: string;
};
