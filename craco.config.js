/** Suppress source-map-loader noise from @sentry/* (maps often missing in published builds). */
module.exports = {
  webpack: {
    configure: (config) => {
      config.ignoreWarnings = [
        ...(config.ignoreWarnings ?? []),
        /Failed to parse source map/,
      ];
      return config;
    },
  },
};