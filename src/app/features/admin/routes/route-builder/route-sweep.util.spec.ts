import { describe, expect, it } from 'vitest';
import { getRepeatedLocalities, sweepRouteByLocality } from './route-sweep.util';

interface MockStop {
    id: string;
    locality: string | null;
    latitude: number;
    longitude: number;
}

describe('route-sweep.util', () => {
    const depot = { lat: 27.495, lng: -99.507 };

    it('detecta colonias que reaparecen separadas en la secuencia', () => {
        const stops: MockStop[] = [
            { id: '1', locality: 'Col. Madero', latitude: 27.488, longitude: -99.510 },
            { id: '2', locality: 'Col. Nueva Era', latitude: 27.481, longitude: -99.562 },
            { id: '3', locality: 'Col. Madero', latitude: 27.489, longitude: -99.511 }
        ];

        expect(getRepeatedLocalities(stops, s => s.locality)).toEqual(['Col. Madero']);
    });

    it('agrupa paradas de la misma colonia de forma consecutiva', () => {
        const stops: MockStop[] = [
            { id: 'm1', locality: 'Col. Madero', latitude: 27.488, longitude: -99.510 },
            { id: 'ne1', locality: 'Col. Nueva Era', latitude: 27.481, longitude: -99.562 },
            { id: 'm2', locality: 'Col. Madero', latitude: 27.489, longitude: -99.511 }
        ];

        const result = sweepRouteByLocality(stops, depot, s => s.locality);
        expect(result).not.toBeNull();
        expect(result!.orderedStops.map(s => s.id)).toEqual(['m2', 'm1', 'ne1']);
        expect(result!.distanceAfterMeters).toBeLessThan(result!.distanceBeforeMeters);
    });

    it('devuelve null cuando las colonias ya son consecutivas', () => {
        const stops: MockStop[] = [
            { id: 'm1', locality: 'Col. Madero', latitude: 27.488, longitude: -99.510 },
            { id: 'm2', locality: 'Col. Madero', latitude: 27.489, longitude: -99.511 },
            { id: 'ne1', locality: 'Col. Nueva Era', latitude: 27.481, longitude: -99.562 }
        ];

        expect(sweepRouteByLocality(stops, depot, s => s.locality)).toBeNull();
    });
});
