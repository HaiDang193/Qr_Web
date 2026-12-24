import type { BloodGroup, Gender } from '@qrcare/shared';

/**
 * Texts of the public QR pages in Vietnamese and English, so a foreign passer-by can help
 * too. Content written by admins (conditions, first aid) stays in Vietnamese.
 */
export type Lang = 'vi' | 'en';

export const LANGS: { value: Lang; label: string; name: string }[] = [
  { value: 'vi', label: 'VI', name: 'Tiếng Việt' },
  { value: 'en', label: 'EN', name: 'English' },
];

const vi = {
  pageTitle: 'Thông tin hỗ trợ',
  languageGroup: 'Ngôn ngữ / Language',
  greeting: 'Xin chào, mình là',
  intro: 'Cảm ơn bạn đã dừng lại. Nếu mình cần giúp, thông tin dưới đây sẽ rất có ích.',
  condition: 'Bệnh lý nền / Tình trạng',
  severity: {
    critical: 'Nguy kịch',
    high: 'Nguy hiểm',
    medium: 'Cần xử lý ngay',
    low: 'Theo dõi',
  } as Record<string, string>,
  callFamily: 'Gọi người nhà',
  call115: 'Gọi 115',
  call115Hint: 'Cấp cứu y tế',
  call113: 'Gọi 113',
  call113Hint: 'Công an',
  aboutMe: 'Thông tin của mình',
  bloodGroup: 'Nhóm máu',
  age: 'Tuổi',
  ageValue: (age: number) => `${age} tuổi`,
  gender: 'Giới tính',
  dateOfBirth: 'Ngày sinh',
  weight: 'Cân nặng',
  height: 'Chiều cao',
  address: 'Địa chỉ',
  privacy:
    'Thông tin được chủ sở hữu đồng ý chia sẻ để được hỗ trợ khi cần. Vui lòng chỉ dùng để giúp người mặc áo và không chia sẻ cho mục đích khác.',
  protectedBy: 'Được bảo vệ bởi',
  pausedTitle: 'Thông tin đang tạm ẩn',
  pausedBody:
    'Chủ áo đã tạm ẩn thông tin cá nhân. Nếu người mặc áo đang cần giúp khẩn cấp, bạn vẫn có thể gọi:',
  unavailableTitle: 'Mã QR không hợp lệ hoặc đã bị thu hồi',
  unavailableBody: 'Mã này hiện không hiển thị thông tin.',
  networkTitle: 'Không tải được thông tin',
  networkBody: 'Vui lòng kiểm tra kết nối mạng rồi thử lại.',
  retry: 'Thử lại',
  emergencyHint: 'Nếu người mặc áo đang cần giúp đỡ khẩn cấp, hãy gọi',
  ambulance: 'cấp cứu',
  police: 'công an',
  or: 'hoặc',
  loading: 'Đang tải thông tin',
  avatarAlt: (name: string) => `Ảnh đại diện của ${name}`,
  noAvatar: (name: string) => `${name} chưa có ảnh đại diện`,
  gendersLabel: { MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' } as Record<Gender, string>,
  unknownBlood: 'Chưa rõ',
  // Emergency location panel and dialog
  sosTitle: 'Cứu hộ khẩn cấp / Báo tai nạn',
  sosBody:
    'Nhấn nút để lấy vị trí GPS chính xác và gửi kèm bản đồ cho người thân qua Zalo hoặc tin nhắn SMS.',
  sosButton: 'Gửi vị trí GPS cho người thân',
  sosDialogTitle: 'Thông tin cứu hộ khẩn cấp',
  close: 'Đóng',
  closeDialog: 'Đóng cửa sổ',
  gotCoords: 'Đã lấy tọa độ GPS chính xác:',
  accuracy: (m: number) => `(Sai số ±${m}m)`,
  map: 'Bản đồ',
  messagePreview: 'Nội dung tin nhắn báo nạn:',
  copy: 'Sao chép',
  copied: 'Đã sao chép!',
  zaloTitle: 'Gửi qua Zalo người thân',
  zaloChat: 'Mở chat Zalo người thân',
  zaloChatHint: 'Nhắn tin trực tiếp qua Zalo',
  openSms: 'Mở tin nhắn →',
  gpsNotYet: 'Chưa lấy được tọa độ GPS',
  copiedHint: 'Hệ thống đã tự động sao chép nội dung và link bản đồ vào bộ nhớ tạm.',
  zaloHint: 'Mở Zalo và Dán (Paste) nội dung tin nhắn để gửi',
  smsTitle: 'Gửi tin nhắn SMS',
  smsHint: 'Tự động mở SMS kèm sẵn link Google Maps',
  callFamilyNow: (phone: string) => `Gọi ngay cho người thân (${phone})`,
  callFamilyDirect: (phone: string) => `Gọi điện thoại khẩn cấp (${phone})`,
  callAmbulance: 'Gọi cứu hộ y tế (Cấp cứu 115)',
  firstAid: 'Hướng dẫn sơ cứu ban đầu',
  firstAidNow: 'Xem cách sơ cứu',
  directContact:
    'Bạn vẫn có thể liên hệ trực tiếp với người thân của người gặp nạn qua các phương thức sau:',
  retryGps: 'Thử lấy lại vị trí GPS',
  gpsUnsupported: 'Trình duyệt của bạn không hỗ trợ định vị GPS.',
  gpsFailed: 'Không thể lấy được vị trí GPS.',
  gpsDenied:
    'Quyền truy cập vị trí bị từ chối. Vui lòng cho phép quyền vị trí trên trình duyệt để gửi tọa độ chính xác.',
  gpsUnavailable:
    'Không xác định được vị trí của thiết bị. Hãy kiểm tra định vị GPS trên điện thoại.',
  gpsTimeout: 'Quá thời gian lấy vị trí GPS. Vui lòng thử lại ở nơi có sóng tốt hơn.',
};

export type PublicStrings = typeof vi;

const en: PublicStrings = {
  pageTitle: 'Support information',
  languageGroup: 'Ngôn ngữ / Language',
  greeting: 'Hi, my name is',
  intro: 'Thank you for stopping. If I need help, the information below will be useful.',
  condition: 'Medical condition',
  severity: {
    critical: 'Critical',
    high: 'Dangerous',
    medium: 'Needs prompt care',
    low: 'Monitor',
  },
  callFamily: 'Call my family',
  call115: 'Call 115',
  call115Hint: 'Ambulance (Vietnam)',
  call113: 'Call 113',
  call113Hint: 'Police (Vietnam)',
  aboutMe: 'About me',
  bloodGroup: 'Blood type',
  age: 'Age',
  ageValue: (age: number) => `${age} years`,
  gender: 'Gender',
  dateOfBirth: 'Date of birth',
  weight: 'Weight',
  height: 'Height',
  address: 'Address',
  privacy:
    'The owner agreed to share this so they can get help. Please use it only to help the person wearing this shirt.',
  protectedBy: 'Protected by',
  pausedTitle: 'Information temporarily hidden',
  pausedBody:
    'The owner has hidden their personal information for now. If the wearer needs urgent help, you can still call:',
  unavailableTitle: 'This QR code is invalid or no longer in use',
  unavailableBody: 'This code does not show any information.',
  networkTitle: 'Could not load the information',
  networkBody: 'Please check your internet connection and try again.',
  retry: 'Try again',
  emergencyHint: 'If the wearer needs urgent help, call',
  ambulance: 'ambulance',
  police: 'police',
  or: 'or',
  loading: 'Loading information',
  avatarAlt: (name: string) => `Photo of ${name}`,
  noAvatar: (name: string) => `${name} has no photo`,
  gendersLabel: { MALE: 'Male', FEMALE: 'Female', OTHER: 'Other' },
  unknownBlood: 'Unknown',
  sosTitle: 'Emergency / Report an accident',
  sosBody:
    'Tap the button to get your exact GPS location and send a map link to the family by Zalo or SMS.',
  sosButton: 'Send GPS location to the family',
  sosDialogTitle: 'Emergency information',
  close: 'Close',
  closeDialog: 'Close window',
  gotCoords: 'Exact GPS location found:',
  accuracy: (m: number) => `(±${m} m)`,
  map: 'Map',
  messagePreview: 'Message to the family (in Vietnamese):',
  copy: 'Copy',
  copied: 'Copied!',
  zaloTitle: 'Send by Zalo to the family',
  zaloChat: 'Open a Zalo chat with the family',
  zaloChatHint: 'Message them directly on Zalo',
  openSms: 'Open SMS →',
  gpsNotYet: 'No GPS location yet',
  copiedHint: 'The message and map link have been copied for you.',
  zaloHint: 'Open Zalo and paste the message to send it',
  smsTitle: 'Send an SMS',
  smsHint: 'Opens SMS with the Google Maps link filled in',
  callFamilyNow: (phone: string) => `Call the family now (${phone})`,
  callFamilyDirect: (phone: string) => `Call the family (${phone})`,
  callAmbulance: 'Call an ambulance (115)',
  firstAid: 'First aid guide',
  firstAidNow: 'See first aid steps',
  directContact: 'You can still contact the family directly:',
  retryGps: 'Try to get the location again',
  gpsUnsupported: 'Your browser cannot share its GPS location.',
  gpsFailed: 'Could not get the GPS location.',
  gpsDenied:
    'Location access was denied. Please allow location access in your browser to send the exact position.',
  gpsUnavailable: 'The device location is unavailable. Please check that GPS is turned on.',
  gpsTimeout:
    'Getting the GPS location took too long. Please try again where the signal is better.',
};

export const PUBLIC_STRINGS: Record<Lang, PublicStrings> = { vi, en };

export function bloodGroupLabel(group: BloodGroup, t: PublicStrings): string {
  if (group === 'UNKNOWN') return t.unknownBlood;
  return group.replace('-', '−');
}
