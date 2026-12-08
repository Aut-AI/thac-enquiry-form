// Wraps app.json.
// - Android: GOOGLE_SERVICES_JSON is a private EAS file variable (the repo is
//   public, so google-services.json is never committed). Without it the app
//   still builds; Android push just stays off.
// - iOS: push is on (Dec 2026). The expo-notifications plugin adds the Push
//   Notifications entitlement; the provisioning profile and the APNs key are
//   managed by EAS (`eas credentials -p ios`). Before this, iOS builds stripped
//   the entitlement because the old profile had no Push.
module.exports = ({ config }) => {
  const out = { ...config };
  const gs = process.env.GOOGLE_SERVICES_JSON;
  if (gs) out.android = { ...config.android, googleServicesFile: gs };
  return out;
};
