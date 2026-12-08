export const markerDiameterMm = 32; // The clickable footprint is independent of the visual control ring.
export const controlRangeInches = 3;
export const nativeMarkers = [
  { color: 'red', skinId: 6201, resource: 'Tokens/ExcaliburRed' },
  { color: 'blue', skinId: 6202, resource: 'Tokens/ExcaliburBlue' },
  { color: 'green', skinId: 6203, resource: 'Tokens/ExcaliburGreen' },
];

export const missionMarkers = Array.from({ length: 5 }, (_, index) => {
  const number = index + 1;
  const color = number === 5 ? 'green' : number % 2 ? 'red' : 'blue';
  const suffix = number === 3 || number === 4 ? `_${number}` : '';
  return {
    number,
    color,
    profileId: `sc_mission_${color}${suffix}`,
    ...(suffix
      ? {}
      : { replacesNativeSkinId: nativeMarkers.find(marker => marker.color === color).skinId }),
  };
});

export function markerProfileId({ number, color }) {
  const marker = missionMarkers.find(marker => marker.number === number && marker.color === color);
  if (!marker) throw new Error(`Unknown mission marker: ${number}/${color}`);
  return marker.profileId;
}

export const markerMenuId = marker =>
  `Starcraft - Terrain - Mission marker ${marker.number} - ${marker.color}`;

export const markerDisplayName = marker => `Mission marker ${marker.number}`;

export function markerTokens() {
  return missionMarkers.map(({ number, color }) => ({
    Id: markerMenuId({ number, color }),
    Name: markerDisplayName({ number, color }),
    Type: 'Token',
    // Native templates skip the oversized unit-link sensor. Measurement is independent.
    IsTemplate: true,
    RadiusBaseDiameterMm: markerDiameterMm,
  }));
}
