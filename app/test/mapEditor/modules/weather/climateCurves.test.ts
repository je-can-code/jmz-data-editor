import { describe, expect, it } from 'vitest';
import type { JsonValue } from '../../../../src/mapEditor/core/model/json.ts';
import type { SkyWeather } from '../../../../src/mapEditor/core/renderer/weatherLayer.ts';
import { climateFor, climateIntensity, climatesFrom, NO_CLIMATES } from '../../../../src/mapEditor/modules/weather/climateCurves.ts';
import type { WeatherDeclaration } from '../../../../src/mapEditor/modules/weather/weatherTags.ts';

/*
 * A place with a climate answers the sky rather than holding steady, as J-Weather-Time has a look a map names answer it
 * (ClimateCurves.apply). No Chef Adventure map names a climate yet, so these hold the plugin's rules on their own: a
 * strength the map names outranks its climate; under a roof, or with no sky driven, there is no sky to answer; and a map
 * naming no climate, or one the config does not know, holds the strength J-Weather settled on from its note. A climate
 * answers by the sky's condition first, since how clear the sky is is no amount, then by the sky's own strength, never the
 * steady one, then by its own default, and with nothing to say the sky's strength stands. A table says nothing for a key
 * it lacks or holds nothing under, and whatever it does say is read as the strength's name, as J-Weather then looks it up
 * among a look's strengths. Names are found as the config holds them, never among what every object holds by birth, and
 * the climates block is read only as a table.
 */
describe('climateCurves', () =>
{
  /**
   * The Forest of Dreams' climate as Chef Adventure's config writes it: foggiest when the sky is clearest.
   */
  const DREAMING = {
    byType: { clear: 'heavy', breezy: 'moderate', overcast: 'light', rain: 'light', monsoon: 'light', mist: 'heavy', snow: 'moderate', sakura: 'moderate' },
    default: 'moderate',
  };

  /**
   * A sky in a condition at a strength.
   * @param {string} type The condition.
   * @param {string} intensity The strength.
   * @returns {SkyWeather} The sky.
   */
  const skyOf = (type: string, intensity: string): SkyWeather => ({ preset: type, intensity, type });

  /**
   * A map naming fog under the sky, in a place answering it through a climate.
   * @param {Partial<WeatherDeclaration>} said What the note says beyond that.
   * @returns {WeatherDeclaration} The declaration.
   */
  const fogIn = (said: Partial<WeatherDeclaration>): WeatherDeclaration => ({ suppressed: false, preset: 'fog', intensity: null, hasSky: true, climate: 'dreaming', ...said });

  describe('climatesFrom and climateFor', () =>
  {
    it('reads the climates as a table, and none from a config holding no table of them', () =>
    {
      // Arrange: a table, none at all, a list and some text.
      const blocks: (JsonValue | undefined)[] = [ { dreaming: DREAMING }, undefined, [ DREAMING ], 'dreaming' ];

      // Act.
      const read = blocks.map(climatesFrom);

      // Assert.
      expect(read)
        .toStrictEqual([ { dreaming: DREAMING }, NO_CLIMATES, NO_CLIMATES, NO_CLIMATES ]);
    });

    it('finds a climate the config holds as a table, and none for no name, a name it lacks, a birthright, or one held as text', () =>
    {
      // Arrange.
      const climates = { dreaming: DREAMING, waking: 'clear skies' };
      const names = [ 'dreaming', null, 'Dreaming', 'constructor', 'waking' ];

      // Act.
      const found = names.map(name => climateFor(name, climates));

      // Assert.
      expect(found)
        .toStrictEqual([ DREAMING, null, null, null, null ]);
    });
  });

  describe('climateIntensity', () =>
  {
    it('answers the sky by its condition, so the forest is foggiest under a clear sky and lightest under rain', () =>
    {
      // Arrange: a light clear sky, and a heavy rain, over fog J-Weather held at its middle strength.
      const skies = [ skyOf('clear', 'light'), skyOf('rain', 'heavy') ];

      // Act.
      const strengths = skies.map(sky => climateIntensity(fogIn({}), sky, 'moderate', { dreaming: DREAMING }));

      // Assert.
      expect(strengths)
        .toStrictEqual([ 'heavy', 'light' ]);
    });

    it('holds the strength J-Weather settled on under a roof, with no sky driven, and in a place naming no climate or one the config lacks', () =>
    {
      // Arrange: under a roof, with no sky at it, naming none, and naming one unknown, each held at the middle strength
      // under a light clear sky, which the forest's climate would answer heavily.
      const sky = skyOf('clear', 'light');
      const asks: [ WeatherDeclaration, SkyWeather | null ][] = [
        [ fogIn({ hasSky: false }), sky ],
        [ fogIn({}), null ],
        [ fogIn({ climate: null }), sky ],
        [ fogIn({ climate: 'waking' }), sky ],
      ];

      // Act.
      const strengths = asks.map(([ declaration, given ]) => climateIntensity(declaration, given, 'moderate', { dreaming: DREAMING }));

      // Assert: neither the sky's light nor the climate's heavy.
      expect(strengths)
        .toStrictEqual([ 'moderate', 'moderate', 'moderate', 'moderate' ]);
    });

    it('lets a strength the map named outrank its climate', () =>
    {
      // Arrange: fog named light in the forest, under a moderate clear sky, which its climate would answer heavily.
      const declaration = fogIn({ intensity: 'light' });

      // Act.
      const strength = climateIntensity(declaration, skyOf('clear', 'moderate'), 'light', { dreaming: DREAMING });

      // Assert.
      expect(strength)
        .toBe('light');
    });

    it('answers by the sky\'s strength where its condition table says nothing, then by its default, then lets the sky\'s stand', () =>
    {
      // Arrange: a climate answering clear by condition and heavy skies by strength, with a default; the same without a
      // default; one saying nothing under clear; and one answering only by strength; each over fog J-Weather held at its
      // middle strength, which is never the strength looked up.
      const climates = {
        byBoth: { byType: { clear: 'heavy' }, byIntensity: { heavy: 'light' }, default: 'moderate' },
        bare: { byType: { clear: 'heavy' } },
        silent: { byType: { clear: null }, default: 'moderate' },
        graded: { byIntensity: { light: 'heavy', moderate: 'light' } },
      };
      const asks: [ string, SkyWeather ][] = [
        [ 'byBoth', skyOf('clear', 'light') ],
        [ 'byBoth', skyOf('rain', 'heavy') ],
        [ 'byBoth', skyOf('rain', 'light') ],
        [ 'bare', skyOf('rain', 'light') ],
        [ 'silent', skyOf('clear', 'light') ],
        [ 'graded', skyOf('snow', 'moderate') ],
        [ 'graded', skyOf('snow', 'heavy') ],
      ];

      // Act.
      const strengths = asks.map(([ climate, sky ]) => climateIntensity(fogIn({ climate }), sky, 'moderate', climates));

      // Assert.
      expect(strengths)
        .toStrictEqual([ 'heavy', 'light', 'moderate', 'light', 'moderate', 'light', 'heavy' ]);
    });

    it('reads whatever a table names as the strength\'s name, and a table held as anything but a table as saying nothing', () =>
    {
      // Arrange: a climate naming a strength by number, and one whose condition table is a list.
      const climates = { numbered: { byType: { clear: 2 } }, listed: { byType: [ 'heavy' ], default: 'light' } };

      // Act.
      const strengths = [ 'numbered', 'listed' ].map(climate => climateIntensity(fogIn({ climate }), skyOf('clear', 'moderate'), 'moderate', climates));

      // Assert.
      expect(strengths)
        .toStrictEqual([ '2', 'light' ]);
    });
  });
});
