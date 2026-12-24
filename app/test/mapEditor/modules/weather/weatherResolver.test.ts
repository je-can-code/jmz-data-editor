import { describe, expect, it } from 'vitest';
import { intensityFor, isSameWeather, resolveWeather } from '../../../../src/mapEditor/modules/weather/weatherResolver.ts';
import type { WeatherDeclaration } from '../../../../src/mapEditor/modules/weather/weatherTags.ts';

/*
 * A map's weather is decided as MapWeatherResolver#resolve decides it, in J-Weather's own order: an opt-out shows
 * nothing whatever the sky does; a look the map names shows wherever it was named; a map naming none under a roof shows
 * nothing; and one naming none under open sky shows whatever the sky is doing, which with nothing driving a sky, as with
 * J-Weather on its own and in the editor until a sky is picked, is nothing at all. A named look runs at the strength the
 * map names, or at its middle rung when it names none, whatever the sky is doing, so nothing about an authored place is
 * left to the sky's roll; only a climate, under open sky with a sky driven, has it answer the sky instead, and only while
 * the map names no strength. A map naming no look takes the sky's own strength, whatever climate it names. Two
 * resolutions are the same weather when their look and strength are, nothing being the same as nothing.
 */
describe('weatherResolver', () =>
{
  const SKY = { preset: 'clear', intensity: 'heavy', type: 'clear' };

  /**
   * A climate answering a clear sky lightly, which the config holds.
   */
  const CLIMATES = { dreaming: { byType: { clear: 'light' } } };

  /**
   * Builds a declaration.
   * @param {Partial<WeatherDeclaration>} said What the note says beyond nothing.
   * @returns {WeatherDeclaration} The declaration.
   */
  const declared = (said: Partial<WeatherDeclaration>): WeatherDeclaration => ({ suppressed: false, preset: null, intensity: null, hasSky: true, climate: null, ...said });

  describe('resolveWeather', () =>
  {
    it('shows nothing on a map that opts out, whatever it names and whatever the sky does', () =>
    {
      // Arrange: an outdoor map naming rain and opting out, under a sky that has its own.
      const declaration = declared({ suppressed: true, preset: 'rain' });

      // Act.
      const weather = resolveWeather(declaration, SKY);

      // Assert.
      expect(weather)
        .toBeNull();
    });

    it('shows the look a map names at its middle strength under a roof, and with no sky driven at all', () =>
    {
      // Arrange: a cave naming motes under a heavy sky, and an outdoor map naming rain with nothing driving a sky.
      const cave = declared({ preset: 'motes', hasSky: false });
      const field = declared({ preset: 'rain' });

      // Act.
      const weathers = [ resolveWeather(cave, SKY), resolveWeather(field, null) ];

      // Assert.
      expect(weathers)
        .toStrictEqual([ { preset: 'motes', intensity: 'moderate' }, { preset: 'rain', intensity: 'moderate' } ]);
    });

    it('holds a look a map names at its middle strength under open sky, whatever strength the sky is at', () =>
    {
      // Arrange: an outdoor map naming rain under a heavy clear sky.
      const declaration = declared({ preset: 'rain' });

      // Act.
      const weather = resolveWeather(declaration, SKY);

      // Assert: the map's own look, at its own strength rather than the sky's.
      expect(weather)
        .toStrictEqual({ preset: 'rain', intensity: 'moderate' });
    });

    it('runs a look at the strength the map names, under open sky and under a roof alike', () =>
    {
      // Arrange: snow named light outdoors under a heavy sky, and motes named heavy in a cave with no sky driven.
      const field = declared({ preset: 'snow', intensity: 'light' });
      const cave = declared({ preset: 'motes', intensity: 'heavy', hasSky: false });

      // Act.
      const weathers = [ resolveWeather(field, SKY), resolveWeather(cave, null) ];

      // Assert.
      expect(weathers)
        .toStrictEqual([ { preset: 'snow', intensity: 'light' }, { preset: 'motes', intensity: 'heavy' } ]);
    });

    it('shows the sky\'s weather on an outdoor map naming none, and nothing with no sky driven', () =>
    {
      // Arrange: an outdoor map naming nothing.
      const declaration = declared({});

      // Act.
      const weathers = [ resolveWeather(declaration, SKY), resolveWeather(declaration, null) ];

      // Assert.
      expect(weathers)
        .toStrictEqual([ { preset: 'clear', intensity: 'heavy' }, null ]);
    });

    it('bends a look the map names through its climate, and leaves the sky\'s own look on a map naming none as it is', () =>
    {
      // Arrange: fog named in a dreaming place, and a dreaming place naming no look, under a heavy clear sky.
      const named = declared({ preset: 'fog', climate: 'dreaming' });
      const unnamed = declared({ climate: 'dreaming' });

      // Act.
      const weathers = [ resolveWeather(named, SKY, CLIMATES), resolveWeather(unnamed, SKY, CLIMATES) ];

      // Assert.
      expect(weathers)
        .toStrictEqual([ { preset: 'fog', intensity: 'light' }, { preset: 'clear', intensity: 'heavy' } ]);
    });

    it('shows nothing on a map with a roof that names nothing, whatever the sky does', () =>
    {
      // Arrange: an interior naming nothing, under a sky that has weather.
      const declaration = declared({ hasSky: false });

      // Act.
      const weather = resolveWeather(declaration, SKY);

      // Assert.
      expect(weather)
        .toBeNull();
    });
  });

  describe('intensityFor', () =>
  {
    it('runs at the strength the map names, and at the middle one when it names none, never at the sky\'s', () =>
    {
      // Arrange: rain named light under a heavy sky, rain naming no strength under it, under a roof, and with none driven.
      const cases: [ WeatherDeclaration, typeof SKY | null ][] = [
        [ declared({ preset: 'rain', intensity: 'light' }), SKY ],
        [ declared({ preset: 'rain' }), SKY ],
        [ declared({ preset: 'rain', hasSky: false }), SKY ],
        [ declared({ preset: 'rain' }), null ],
      ];

      // Act.
      const intensities = cases.map(([ declaration, sky ]) => intensityFor(declaration, sky));

      // Assert.
      expect(intensities)
        .toStrictEqual([ 'light', 'moderate', 'moderate', 'moderate' ]);
    });

    it('answers the sky through a climate the config holds, only under open sky with a sky driven, and only with no strength named', () =>
    {
      // Arrange: a dreaming place under the sky, the same under a roof, the same with no sky driven, the same naming a
      // strength, and a place naming no climate, each naming fog.
      const cases: [ WeatherDeclaration, typeof SKY | null ][] = [
        [ declared({ preset: 'fog', climate: 'dreaming' }), SKY ],
        [ declared({ preset: 'fog', climate: 'dreaming', hasSky: false }), SKY ],
        [ declared({ preset: 'fog', climate: 'dreaming' }), null ],
        [ declared({ preset: 'fog', climate: 'dreaming', intensity: 'heavy' }), SKY ],
        [ declared({ preset: 'fog' }), SKY ],
      ];

      // Act.
      const intensities = cases.map(([ declaration, sky ]) => intensityFor(declaration, sky, CLIMATES));

      // Assert.
      expect(intensities)
        .toStrictEqual([ 'light', 'moderate', 'moderate', 'heavy', 'moderate' ]);
    });
  });

  describe('isSameWeather', () =>
  {
    it('compares by look and strength, nothing being the same only as nothing', () =>
    {
      // Arrange.
      const rain = { preset: 'rain', intensity: 'moderate' };
      const pairs: [ typeof rain | null, typeof rain | null ][] = [
        [ rain, { preset: 'rain', intensity: 'moderate' } ],
        [ rain, { preset: 'rain', intensity: 'heavy' } ],
        [ rain, { preset: 'snow', intensity: 'moderate' } ],
        [ null, null ],
        [ null, rain ],
        [ rain, null ],
      ];

      // Act.
      const same = pairs.map(([ left, right ]) => isSameWeather(left, right));

      // Assert.
      expect(same)
        .toStrictEqual([ true, false, false, true, false, false ]);
    });
  });
});
