import { describe, expect, it } from 'vitest';
import { ColoniaService } from './colonia.service';

describe('ColoniaService', () => {
    const service = new ColoniaService();

    it('detecta colonias del catálogo NLD por texto y proximidad', () => {
        const byText = service.classifyAddress('Calle Guerrero 120, Col. Madero', 27.488, -99.51);
        expect(byText.name).toBe('Col. Madero');
        expect(byText.isPickup).toBe(false);

        const byGps = service.classifyAddress('Av. Sin Nombre 45', 27.4808, -99.5625);
        expect(byGps.name).toBe('Col. Nueva Era');
    });

    it('extrae colonias genéricas para tiendas fuera de Nuevo Laredo', () => {
        const mty = service.classifyAddress('Calle Hidalgo 500, Col. Del Valle, San Pedro', 25.657, -100.369);
        expect(mty.name).toBe('Col. Del Valle');
        expect(mty.isPickup).toBe(false);
    });

    it('clasifica correctamente pickup en tienda', () => {
        const pickup = service.classifyAddress('Pasa a recoger en tienda', null, null);
        expect(pickup.isPickup).toBe(true);
    });
});
