import { describe, expect, it } from 'vitest';
import { CommandCatalog } from '../../../../src/mapEditor/core/commands/CommandCatalog.ts';
import { PluginModuleRegistry } from '../../../../src/mapEditor/core/modules/PluginModuleRegistry.ts';
import { BubbleOverPicker } from '../../../../src/mapEditor/modules/bubbles/BubbleOverPicker.tsx';
import { bubblesModule } from '../../../../src/mapEditor/modules/bubbles/bubblesModule.ts';
import { describeBubble } from '../../../../src/mapEditor/modules/bubbles/bubbleTargets.ts';
import { SHIPPED_MODULES } from '../../../../src/mapEditor/services/pluginModules.ts';
import type { PluginsJsEntry } from '../../../../src/services/plugins/PluginsJsReader.ts';

/*
 * J-Message-Bubbles' module switches on with the plugin and adds one setting to every Show Text command: the Bubble over
 * picker, with the words the message preview names its code by. It adds nothing while the plugin is off, takes the
 * setting back once the plugin is switched off, and ships with the editor.
 */
describe('bubblesModule', () =>
{
  /**
   * J-Message-Bubbles as Chef Adventure lists it, enabled or not.
   * @param {boolean} status Whether it is enabled.
   * @returns {PluginsJsEntry} The entry.
   */
  const plugin = (status: boolean): PluginsJsEntry => ({
    name: 'j/message/ext/J-Message-Bubbles',
    status,
    description: '[v1.0.0 MESSAGE-BUBBLES] A J-Message extension that floats messages above whoever is speaking.',
    parameters: {},
  });

  it('adds the Bubble over setting while the plugin is enabled', () =>
  {
    // Arrange.
    const registry = new PluginModuleRegistry(new CommandCatalog());

    // Act.
    registry.activate([ bubblesModule ], [ plugin(true) ]);

    // Assert.
    const settings = registry.messageSettings();
    expect([ registry.isActive('bubbles'), settings.map(setting => setting.id), settings[0].component, settings[0].describeCode ])
      .toStrictEqual([ true, [ 'bubbles.over' ], BubbleOverPicker, describeBubble ]);
  });

  it('adds nothing while the plugin is disabled, and takes the setting back once it is switched off', () =>
  {
    // Arrange: the plugin enabled, then switched off; and a registry where it was never on.
    const switchedOff = new PluginModuleRegistry(new CommandCatalog());
    switchedOff.activate([ bubblesModule ], [ plugin(true) ]);
    const before = switchedOff.messageSettings().length;
    const neverOn = new PluginModuleRegistry(new CommandCatalog());

    // Act.
    switchedOff.activate([ bubblesModule ], [ plugin(false) ]);
    neverOn.activate([ bubblesModule ], [ plugin(false) ]);

    // Assert.
    expect([ before, switchedOff.messageSettings(), neverOn.isActive('bubbles'), neverOn.messageSettings() ])
      .toStrictEqual([ 1, [], false, [] ]);
  });

  it('ships with the editor', () =>
  {
    // Arrange: nothing beyond the modules the editor ships.

    // Act.
    const shipped = SHIPPED_MODULES.includes(bubblesModule);

    // Assert.
    expect(shipped)
      .toBe(true);
  });
});
