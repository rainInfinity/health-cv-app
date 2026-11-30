module.exports = {
  dependency: {
    platforms: {
      ios: null,
      android: {
        sourceDir: './android',
        packageImportPath: 'import com.healthcvapp.cloudsync.NitroCloudSyncPackage;',
        packageInstance: 'new NitroCloudSyncPackage()',
      },
    },
  },
};
