export const TRACKS = [
    {
        id: "urban-sprint",
        name: "Urban Sprint",
        description: "Circuito urbano rápido: rectas largas, muros cercanos y curvas enlazadas.",
        width: 18,
        palette: { sky: 0x91c9e8, fog: 0xa8c7d5, ground: 0x334c32, road: 0x292d30 },
        points: [
            [-112, 0, 118], [58, 0.8, 126], [143, 1.4, 106], [190, 2.2, 50],
            [190, 1.5, -56], [112, 0.4, -122], [-112, -0.4, -122], [-174, -1.1, -85],
            [-190, -0.7, 18], [-158, -0.2, 94],
        ],
        stands: [-145, 145],
    },
    {
        id: "mountain-pass",
        name: "Mountain Pass",
        description: "Montaña con rasantes, peraltes suaves y cambios de altura más marcados.",
        width: 17,
        palette: { sky: 0x8ca6bd, fog: 0x9aabb4, ground: 0x263d2b, road: 0x34383a },
        points: [
            [-132, 2, 92], [-55, 8, 136], [38, 13, 121], [116, 7, 86], [156, 1, 18],
            [122, -4, -58], [54, -1, -126], [-38, 6, -142], [-122, 1, -98], [-170, -5, -26],
        ],
        stands: [-178],
    },
    {
        id: "technical-hairpins",
        name: "Technical Hairpins",
        description: "Tramo técnico con horquillas, curvas cerradas y un peralte de salida.",
        width: 16,
        palette: { sky: 0xb3a1a0, fog: 0xb8aa9e, ground: 0x3c4230, road: 0x2e3032 },
        points: [
            [-118, 0, 112], [-25, 2, 128], [58, 3, 102], [78, 4, 42], [22, 1, 14],
            [78, -1, -42], [50, -2, -112], [-34, -4, -122], [-96, -1, -82], [-58, 2, -30],
            [-150, 4, 4], [-176, 1, 72],
        ],
        stands: [150],
    },
];

export function getTrackDefinition(trackId) {
    return TRACKS.find((track) => track.id === trackId) || TRACKS[0];
}
