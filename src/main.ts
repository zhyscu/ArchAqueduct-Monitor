import { createApp } from 'vue'
import App from './App.vue'
import './replica.css'
import './flicker-fix.css'
import './exact-upload.css'
import './exact-six.css'
import './interactions.css'
import './threshold-panel.css'
import './threshold-panel-fit.css'
import './vector-mode.css'
import './list-actions.css'
import './cloud-controls.css'
import './analysis-charts.css'
import './sensor-history-pop.css'
import './system-panels.css'
import { installInteractions } from './interactions'
createApp(App).mount('#app')
installInteractions()






