import { FirebaseError } from "firebase/app";

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  "auth/invalid-credential": "E-posta adresi veya şifre hatalı.",
  "auth/wrong-password": "Girdiğiniz şifre hatalı.",
  "auth/user-not-found": "Bu e-posta adresine kayıtlı bir hesap bulunamadı.",
  "auth/invalid-email": "Lütfen geçerli bir e-posta adresi girin.",
  "auth/email-already-in-use": "Bu e-posta adresi zaten başka bir hesapta kullanılıyor.",
  "auth/weak-password": "Şifre en az 6 karakter uzunluğunda olmalıdır.",
  "auth/missing-password": "Lütfen şifrenizi girin.",
  "auth/missing-email": "Lütfen e-posta adresinizi girin.",
  "auth/too-many-requests":
    "Çok fazla başarısız deneme yapıldı. Lütfen birkaç dakika sonra tekrar deneyin.",
  "auth/user-disabled": "Bu hesap devre dışı bırakılmış.",
  "auth/popup-closed-by-user": "Google giriş penceresi kapatıldı.",
  "auth/cancelled-popup-request": "Giriş isteği iptal edildi. Lütfen tekrar deneyin.",
  "auth/popup-blocked":
    "Tarayıcı açılır pencereyi (popup) engelledi. Lütfen popup izni verip tekrar deneyin.",
  "auth/account-exists-with-different-credential":
    "Bu e-posta başka bir giriş yöntemiyle kayıtlı. Lütfen o yöntemle giriş yapın.",
  "auth/operation-not-allowed":
    "Bu giriş yöntemi Firebase Console üzerinde etkinleştirilmemiş.",
  "auth/operation-not-supported-in-this-environment":
    "Bu tarayıcı ortamında açılır pencere desteklenmiyor, yönlendirme ile devam ediliyor.",
  "auth/unauthorized-domain":
    "Bu alan adı Firebase Authentication yetkili alan adları listesinde değil.",
  "auth/network-request-failed":
    "Ağ bağlantısı hatası. İnternet bağlantınızı kontrol edip tekrar deneyin.",
  "auth/requires-recent-login":
    "Güvenlik nedeniyle bu işlem için yeniden giriş yapmanız gerekiyor.",
  "permission-denied": "Bu işlem için yetkiniz yok.",
  "PERMISSION_DENIED": "Bu işlem için veritabanı yetkiniz yok.",
};

export function getTurkishFirebaseError(
  error: unknown,
  fallback = "Bir hata oluştu. Lütfen tekrar deneyin."
): string {
  if (error instanceof FirebaseError) {
    return AUTH_ERROR_MESSAGES[error.code] ?? `${fallback} (${error.code})`;
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string"
  ) {
    const code = (error as { code: string }).code;
    if (AUTH_ERROR_MESSAGES[code]) return AUTH_ERROR_MESSAGES[code];
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}
