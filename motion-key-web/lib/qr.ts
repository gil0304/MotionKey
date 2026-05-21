import QRCode from "qrcode";

/**
 * Render a QR code as a PNG data URL. We embed the enrollment URL the iOS
 * app understands: `motionkey://enroll?token=<urlsafe>&base=<encoded api base>`.
 *
 * The iOS app's in-app scanner reads this URL and triggers enrollment.
 */
export const renderEnrollmentQR = async (url: string): Promise<string> => {
  return QRCode.toDataURL(url, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 320,
    color: {
      // Match the dark-theme background of /settings/2fa.
      dark: "#f5f5f7",
      light: "#14141a",
    },
  });
};

/** Build the enrollment URL embedded in the QR / email. */
export const buildEnrollmentURL = (token: string, apiBase: string): string => {
  const params = new URLSearchParams({ token, base: apiBase });
  return `motionkey://enroll?${params.toString()}`;
};
