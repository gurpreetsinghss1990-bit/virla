// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');
const path = require('path');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Ignore iCloud sync files and unused @expo/vector-icons font files
config.resolver.blockList = [
  /.*\.icloud$/,
  /node_modules\/.*\.node\.icloud$/,
  /\.git\/index\.lock$/,
  /node_modules\/@expo\/vector-icons\/build\/vendor\/react-native-vector-icons\/Fonts\/(AntDesign|Entypo|EvilIcons|FontAwesome|FontAwesome5_Brands|FontAwesome5_Regular|FontAwesome5_Solid|FontAwesome6_Brands|FontAwesome6_Regular|FontAwesome6_Solid|Fontisto|Foundation|MaterialIcons|Octicons|SimpleLineIcons|Zocial)\.ttf$/
];

const mapsMockPath = path.resolve(__dirname, 'src/mocks/react-native-maps.web.js');
const payphiMockPath = path.resolve(__dirname, 'src/mocks/react-native-payphi-sdk.web.js');

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web') {
    if (moduleName === 'react-native-maps') {
      return {
        filePath: mapsMockPath,
        type: 'sourceFile',
      };
    }
    if (moduleName === 'react-native-payphi-sdk') {
      return {
        filePath: payphiMockPath,
        type: 'sourceFile',
      };
    }
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = withNativeWind(config, { input: './src/global.css' });
