import '@fontsource-variable/archivo/wdth.css';
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import './theme/keystone.css';
import './styles.css';
import { createRoot } from 'react-dom/client';
import { Theme } from '@astryxdesign/core/theme';
import { keystoneTheme } from './theme/keystone.js';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(<Theme theme={keystoneTheme} mode="light"><App /></Theme>);
