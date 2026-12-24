import type { PluginModule } from '../../core/modules/PluginModule.ts';
import { BubbleOverPicker } from './BubbleOverPicker.tsx';
import { describeBubble } from './bubbleTargets.ts';

/**
 * J-Message-Bubbles' file name, as js/plugins.js lists it.
 */
const BUBBLES_PLUGIN = 'J-Message-Bubbles';

/**
 * What the editor knows of J-Message-Bubbles, while it is enabled: who a message floats over. Every Show Text command
 * offers a Bubble over picker under its window's look and place, which writes the plugin's code into the text for the
 * author, and the message preview names whoever that code floats the message over.
 */
const bubblesModule: PluginModule = {
  id: 'bubbles',
  title: 'J-Message-Bubbles',
  plugins: [ BUBBLES_PLUGIN ],
  register: contributions =>
  {
    contributions.messageSetting({ id: 'bubbles.over', component: BubbleOverPicker, describeCode: describeBubble });
  },
};

export { BUBBLES_PLUGIN, bubblesModule };
