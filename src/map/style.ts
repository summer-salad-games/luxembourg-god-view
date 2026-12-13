import type { StyleSpecification } from 'maplibre-gl'

export const geoportailStyleUrl = 'https://vectortiles.geoportail.lu/styles/topomap_gray/style.json'

export function mutedTerrain(style: StyleSpecification): StyleSpecification {
  return {
    ...style,
    layers: style.layers.map((layer) => {
      switch (layer.type) {
        case 'background':
          return { ...layer, paint: { ...layer.paint, 'background-color': '#ecede5' } }
        case 'raster':
          return layer.id === 'lu_hillshade'
            ? { ...layer, paint: { ...layer.paint, 'raster-opacity': 0.63, 'raster-brightness-min': 0.72 } }
            : layer
        case 'fill':
          if (layer.id === 'water' || layer.id === 'lu_water') {
            return { ...layer, paint: { ...layer.paint, 'fill-color': '#b3c9cc', 'fill-outline-color': '#a0b7bc' } }
          }
          if (layer.id === 'landcover_wood' || (layer.id.startsWith('lu_landuse_wood_') && !layer.id.endsWith('_pattern'))) {
            return { ...layer, paint: { ...layer.paint, 'fill-color': '#c1cdb5' } }
          }
          return layer
        case 'line':
          if (layer.id === 'waterway' || layer.id === 'lu_waterway') {
            return { ...layer, paint: { ...layer.paint, 'line-color': '#8eaeb6' } }
          }
          if (layer.id === 'lu_admin_country') {
            return {
              ...layer,
              paint: {
                ...layer.paint,
                'line-color': '#617970',
                'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1, 8, 2, 14, 3.5, 20, 6],
              },
            }
          }
          return layer
        case 'symbol':
          if (layer.id === 'lu_place-label_city') {
            return {
              ...layer,
              minzoom: 7,
              layout: { ...layer.layout, 'text-size': ['interpolate', ['linear'], ['zoom'], 7, 11, 10, 15, 11, 17] },
            }
          }
          return layer
        default:
          return layer
      }
    }),
  }
}
