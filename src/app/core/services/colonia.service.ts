import { Injectable } from '@angular/core';

export interface ColoniaInfo {
    name: string;
    lat: number;
    lng: number;
    zone: string;
    keywords: string[];
}

export const NLD_COLONIAS_CATALOG: ColoniaInfo[] = [
    // Zona Poniente
    { name: 'Col. Voluntad y Trabajo', lat: 27.5120, lng: -99.5690, zone: 'Poniente', keywords: ['voluntad y trabajo', 'borreguera', 'la borreguera', 'voluntad', 'vyt'] },
    { name: 'Col. Francisco Villa', lat: 27.4366, lng: -99.6078, zone: 'Poniente', keywords: ['francisco villa', 'pancho villa', 'fco villa'] },
    { name: 'Col. Buena Vista', lat: 27.5015, lng: -99.5550, zone: 'Poniente', keywords: ['buena vista', 'buenavista'] },
    { name: 'Col. Nueva Era', lat: 27.4808, lng: -99.5625, zone: 'Poniente', keywords: ['nueva era'] },
    { name: 'Villas de San Miguel', lat: 27.4740, lng: -99.6050, zone: 'Poniente', keywords: ['villas de san miguel', 'san miguel', 'villas de sn miguel', 'v. san miguel'] },
    { name: 'Fracc. El Campanario', lat: 27.4580, lng: -99.5910, zone: 'Poniente', keywords: ['campanario', 'el campanario', 'campanario y oradel'] },
    { name: 'Col. Solidaridad', lat: 27.4920, lng: -99.5870, zone: 'Poniente', keywords: ['solidaridad'] },
    { name: 'Col. La Fe', lat: 27.4790, lng: -99.5620, zone: 'Poniente', keywords: ['la fe', 'fracc la fe'] },
    { name: 'Col. Las Torres', lat: 27.4730, lng: -99.5480, zone: 'Poniente', keywords: ['torres', 'las torres'] },
    { name: 'Reservas Territoriales', lat: 27.4640, lng: -99.5760, zone: 'Poniente', keywords: ['reservas', 'reservas territoriales'] },
    { name: 'Col. 150 Aniversario', lat: 27.4790, lng: -99.6220, zone: 'Poniente', keywords: ['150 aniversario', 'aniversario'] },
    { name: 'Fracc. El Progreso', lat: 27.4700, lng: -99.6150, zone: 'Poniente', keywords: ['progreso', 'el progreso'] },
    { name: 'Col. Cavazos Lerma', lat: 27.4390, lng: -99.6050, zone: 'Poniente', keywords: ['cavazos lerma', 'cavazos', 'manuel cavazos'] },
    { name: 'Valles de San Agustín', lat: 27.4560, lng: -99.6120, zone: 'Poniente', keywords: ['valles de san agustin', 'san agustin', 'san agustín'] },
    { name: 'Valles de Anáhuac', lat: 27.4950, lng: -99.6200, zone: 'Poniente', keywords: ['valles de anahuac', 'anahuac', 'anáhuac'] },

    // Zona Oriente / Centro
    { name: 'Sector Centro', lat: 27.4950, lng: -99.5075, zone: 'Oriente', keywords: ['centro', 'sector centro', 'primer cuadro'] },
    { name: 'Col. Madero', lat: 27.4880, lng: -99.5100, zone: 'Oriente', keywords: ['madero', 'fracc madero'] },
    { name: 'Col. Viveros', lat: 27.4940, lng: -99.4990, zone: 'Oriente', keywords: ['viveros'] },
    { name: 'Col. Jardín', lat: 27.4785, lng: -99.5130, zone: 'Oriente', keywords: ['jardin', 'jardín'] },
    { name: 'Col. Campestre', lat: 27.4690, lng: -99.5240, zone: 'Oriente', keywords: ['campestre', 'fracc campestre'] },
    { name: 'Col. Juárez', lat: 27.4840, lng: -99.5290, zone: 'Oriente', keywords: ['juarez', 'juárez', 'benito juarez', 'benito juárez'] },
    { name: 'Col. Guerrero', lat: 27.4770, lng: -99.5030, zone: 'Oriente', keywords: ['guerrero'] },
    { name: 'Col. Mirador', lat: 27.4610, lng: -99.5170, zone: 'Oriente', keywords: ['mirador', 'el mirador'] },
    { name: 'Col. San Rafael', lat: 27.4635, lng: -99.5060, zone: 'Oriente', keywords: ['san rafael'] },
    { name: 'Col. Palacios', lat: 27.4990, lng: -99.5330, zone: 'Oriente', keywords: ['palacios'] },
    { name: 'Col. Victoria', lat: 27.4910, lng: -99.5220, zone: 'Oriente', keywords: ['victoria'] },
    { name: 'Col. Hidalgo', lat: 27.4995, lng: -99.5220, zone: 'Oriente', keywords: ['hidalgo'] },
    { name: 'Col. Militar', lat: 27.4705, lng: -99.5090, zone: 'Oriente', keywords: ['militar', 'cuartel militar'] },
    { name: 'Col. Longoria', lat: 27.4850, lng: -99.5050, zone: 'Oriente', keywords: ['longoria'] },
    { name: 'Col. Hipódromo', lat: 27.4950, lng: -99.5400, zone: 'Oriente', keywords: ['hipodromo', 'hipódromo'] },
    { name: 'Col. 20 de Noviembre', lat: 27.4920, lng: -99.5140, zone: 'Oriente', keywords: ['20 de noviembre', 'veinte de noviembre'] },
    { name: 'Col. La Rosita', lat: 27.4890, lng: -99.5350, zone: 'Oriente', keywords: ['rosita', 'la rosita'] },

    // Zona Sur
    { name: 'Infonavit Fundadores', lat: 27.4482, lng: -99.5114, zone: 'Sur', keywords: ['fundadores', 'infonavit fundadores', 'infonavit'] },
    { name: 'Fracc. Los Fresnos', lat: 27.4465, lng: -99.5525, zone: 'Sur', keywords: ['fresnos', 'los fresnos'] },
    { name: 'Col. Concordia', lat: 27.4370, lng: -99.5260, zone: 'Sur', keywords: ['concordia', 'la concordia', 'haciendas de la concordia'] },
    { name: 'Col. Santa Fe', lat: 27.4470, lng: -99.5110, zone: 'Sur', keywords: ['santa fe'] },
    { name: 'Col. Los Presidentes', lat: 27.4290, lng: -99.5360, zone: 'Sur', keywords: ['presidentes', 'los presidentes'] },
    { name: 'Col. Roma', lat: 27.4570, lng: -99.5390, zone: 'Sur', keywords: ['roma', 'fracc roma'] },
    { name: 'Col. Los Encinos', lat: 27.4310, lng: -99.5530, zone: 'Sur', keywords: ['encinos', 'los encinos'] },
    { name: 'Col. Las Alamedas', lat: 27.4600, lng: -99.5560, zone: 'Sur', keywords: ['alamedas', 'las alamedas'] },
    { name: 'Colinas del Sur', lat: 27.4140, lng: -99.5340, zone: 'Sur', keywords: ['colinas del sur', 'colinas'] },
    { name: 'Fracc. Los Aztecas', lat: 27.4800, lng: -99.5360, zone: 'Sur', keywords: ['aztecas', 'los aztecas'] },
    { name: 'Col. ISSSTE', lat: 27.4700, lng: -99.5180, zone: 'Sur', keywords: ['issste', 'fovissste'] },
    { name: 'Fracc. San José', lat: 27.4550, lng: -99.5150, zone: 'Sur', keywords: ['san jose', 'san josé'] },
    { name: 'Fracc. Las Américas', lat: 27.4680, lng: -99.5380, zone: 'Sur', keywords: ['americas', 'las americas', 'las américas'] },
    { name: 'Col. Alianza', lat: 27.4860, lng: -99.5530, zone: 'Sur', keywords: ['alianza', 'alianza para la produccion'] },

    // Zona Kilómetros
    { name: 'Valle Elizondo', lat: 27.3450, lng: -99.5550, zone: 'Kilometros', keywords: ['valle elizondo', 'elizondo'] },
    { name: 'Km 10 a Km 18', lat: 27.3800, lng: -99.5300, zone: 'Kilometros', keywords: ['km 10', 'km 12', 'km 13', 'km 14', 'km 15', 'km 18', 'kilometro', 'kilometros'] },
    { name: 'Fracc. Los Cántaros', lat: 27.4180, lng: -99.5390, zone: 'Kilometros', keywords: ['cantaros', 'los cantaros', 'cántaros'] },
    { name: 'Granjas Treviño', lat: 27.3600, lng: -99.5400, zone: 'Kilometros', keywords: ['granjas trevino', 'granjas treviño', 'trevino', 'treviño'] },
    { name: 'Granjas Regina', lat: 27.3550, lng: -99.5450, zone: 'Kilometros', keywords: ['granjas regina'] }
];

const ALL_CATALOG_KEYWORDS = NLD_COLONIAS_CATALOG
    .flatMap(colonia => colonia.keywords.map(keyword => ({ colonia, keyword, len: keyword.length })))
    .sort((a, b) => b.len - a.len);

const EXPLICIT_COLONIA_REGEX = /\b(?:col\.?|colonia|fracc\.?|fraccionamiento|residencial|sector|barrio)\s+([a-záéíóúñ0-9][a-záéíóúñ0-9\s.-]{2,36})/i;

@Injectable({ providedIn: 'root' })
export class ColoniaService {
    /**
     * Clasifica la colonia/fraccionamiento de una dirección para el segundo barrido.
     * Soporta tanto el catálogo de Nuevo Laredo (texto y proximidad GPS) como
     * extracción genérica de "Col. / Fracc. / Colonia ..." para cualquier ciudad.
     */
    classifyAddress(
        address?: string | null,
        lat?: number | null,
        lng?: number | null,
        type?: string
    ): { name: string; lat: number; lng: number; isPickup: boolean; zone: string } {
        if (!address || !address.trim() || type === 'PickUp') {
            return { name: 'Pickup (Tienda)', lat: lat ?? 27.4861, lng: lng ?? -99.5069, isPickup: true, zone: 'Pickup' };
        }

        const norm = this.normalize(address);
        if (this.isPickupKeyword(norm)) {
            return { name: 'Pickup (Tienda)', lat: lat ?? 27.4861, lng: lng ?? -99.5069, isPickup: true, zone: 'Pickup' };
        }

        // 1) Coincidencia explícita con el catálogo NLD cuando está en rango o por texto exacto
        const inNldBounds = lat == null || lng == null
            || (lat >= 27.20 && lat <= 27.70 && lng >= -99.75 && lng <= -99.40);

        const genericMatch = address.match(EXPLICIT_COLONIA_REGEX);
        const explicitColoniaText = genericMatch?.[1]
            ? this.normalize(
                genericMatch[1]
                    .split(/[,;\n#]/)[0]
                    .replace(/\b(cp|c\.p\.?)\s*\d{4,5}.*$/i, '')
                    .trim()
            )
            : '';

        if (inNldBounds && explicitColoniaText) {
            for (const entry of ALL_CATALOG_KEYWORDS) {
                const normKw = this.normalize(entry.keyword);
                const regex = new RegExp(`\\b${this.escapeRegex(normKw)}\\b`, 'i');
                if (regex.test(explicitColoniaText)) {
                    return {
                        name: entry.colonia.name,
                        lat: entry.colonia.lat,
                        lng: entry.colonia.lng,
                        isPickup: false,
                        zone: entry.colonia.zone
                    };
                }
            }
        }

        if (inNldBounds) {
            for (const entry of ALL_CATALOG_KEYWORDS) {
                const normKw = this.normalize(entry.keyword);
                const regex = new RegExp(`\\b${this.escapeRegex(normKw)}\\b`, 'i');
                if (regex.test(norm)) {
                    return {
                        name: entry.colonia.name,
                        lat: entry.colonia.lat,
                        lng: entry.colonia.lng,
                        isPickup: false,
                        zone: entry.colonia.zone
                    };
                }
            }
        }

        // 2) Extracción genérica multi-ciudad ("Col. Del Valle", "Fracc. Las Brisas", etc.)
        if (genericMatch?.[1]) {
            const cleaned = genericMatch[1]
                .split(/[,;\n#]/)[0]
                .replace(/\b(cp|c\.p\.?)\s*\d{4,5}.*$/i, '')
                .trim();
            if (cleaned.length >= 3) {
                const formatted = cleaned
                    .split(/\s+/)
                    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
                    .join(' ');
                return {
                    name: `Col. ${formatted}`,
                    lat: lat ?? 0,
                    lng: lng ?? 0,
                    isPickup: false,
                    zone: 'General'
                };
            }
        }

        // 3) Proximidad GPS en Nuevo Laredo (hasta 2.8 km)
        if (lat != null && lng != null && lat >= 27.20 && lat <= 27.70 && lng >= -99.75 && lng <= -99.40) {
            let closest: ColoniaInfo | null = null;
            let minDistance = Infinity;
            for (const c of NLD_COLONIAS_CATALOG) {
                const d = this.haversineKm(lat, lng, c.lat, c.lng);
                if (d < minDistance) {
                    minDistance = d;
                    closest = c;
                }
            }
            if (closest && minDistance <= 2.8) {
                return {
                    name: closest.name,
                    lat: closest.lat,
                    lng: closest.lng,
                    isPickup: false,
                    zone: closest.zone
                };
            }
        }

        return {
            name: 'Otras Colonias',
            lat: lat ?? 27.4861,
            lng: lng ?? -99.5150,
            isPickup: false,
            zone: 'Otras'
        };
    }

    private normalize(input: string): string {
        return input
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/\s+/g, ' ')
            .trim();
    }

    private isPickupKeyword(norm: string): boolean {
        return /\b(pickup|pick up|recoge en tienda|pasa a recoger|entrega en tienda|sucursal)\b/i.test(norm);
    }

    private escapeRegex(value: string): string {
        return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    private haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
        const R = 6371;
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLng = (lng2 - lng1) * Math.PI / 180;
        const a = Math.sin(dLat / 2) ** 2
            + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
}
