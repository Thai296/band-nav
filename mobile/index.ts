import { registerRootComponent } from 'expo';

// Must load before the app registers: defines the background location task
// (and creates the BLE manager with state restoration) at module load time.
import './src/locationTask';
import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
