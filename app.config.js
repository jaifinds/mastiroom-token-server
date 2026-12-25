const appJson = require('./app.json');

module.exports = ({ config }) => {
  const baseExpo = appJson.expo ?? config ?? {};

  return {
    ...baseExpo,
    android: {
      ...baseExpo.android,
      googleServicesFile: process.env.GOOGLE_SERVICES_JSON || './google-services.json',
    },
  };
};
