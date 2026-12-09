'use client';

import React, { useEffect, useMemo, useState } from 'react';
import PortalPageShell from '@/components/PortalPageShell';

interface StoryPhoto {
  src: string;
  alt: string;
  caption?: string;
}

interface FieldStory {
  id: string;
  title: string;
  province: string;
  lgu: string;
  program: string;
  dateLabel: string;
  summary: string;
  narrative: string;
  photos: StoryPhoto[];
}

const PROVINCE_FILTERS = [
  'All Provinces',
  'Agusan del Norte',
  'Agusan del Sur',
  'Butuan City',
  'Dinagat Islands',
  'Surigao del Norte',
  'Surigao del Sur',
] as const;

const FIELD_STORIES: FieldStory[] = [
  // PROVINCE OF AGUSAN DEL NORTE
  {
    id: 'adn-poblacion-1',
    title: 'Brgy. Poblacion Field Documentation',
    province: 'Agusan del Norte',
    lgu: 'Brgy. Poblacion, Agusan del Norte',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Field documentation and highlights from Brgy. Poblacion, Agusan del Norte.',
    narrative:
      'Ibutang dinhi ang kompletong caption o field narrative para sa Brgy. Poblacion, Agusan del Norte.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-norte/brgy-poblacion/1.jpg',
        alt: 'Brgy. Poblacion Agusan del Norte photo 1',
        caption: 'Brgy. Poblacion (Agusan del Norte) — Photo 1',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-norte/brgy-poblacion/2.JPG',
        alt: 'Brgy. Poblacion Agusan del Norte photo 2',
        caption: 'Brgy. Poblacion (Agusan del Norte) — Photo 2',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-norte/brgy-poblacion/3.JPG',
        alt: 'Brgy. Poblacion Agusan del Norte photo 3',
        caption: 'Brgy. Poblacion (Agusan del Norte) — Photo 3',
      },
    ],
  },
  {
    id: 'adn-kitcharao-1',
    title: 'Kitcharao Field Documentation',
    province: 'Agusan del Norte',
    lgu: 'Kitcharao, Agusan del Norte',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Field documentation and highlights from Kitcharao, Agusan del Norte.',
    narrative:
      'Ibutang dinhi ang kompletong caption o field narrative para sa Kitcharao, Agusan del Norte.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-norte/kitcharao/1.JPG',
        alt: 'Kitcharao photo 1',
        caption: 'Kitcharao — Photo 1',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-norte/kitcharao/2.JPG',
        alt: 'Kitcharao photo 2',
        caption: 'Kitcharao — Photo 2',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-norte/kitcharao/3.JPG',
        alt: 'Kitcharao photo 3',
        caption: 'Kitcharao — Photo 3',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-norte/kitcharao/4.JPG',
        alt: 'Kitcharao photo 4',
        caption: 'Kitcharao — Photo 4',
      },
    ],
  },
  {
    id: 'adn-sitio-mantingue-1',
    title: 'Sitio Mantingue Field Documentation',
    province: 'Agusan del Norte',
    lgu: 'Sitio Mantingue, Agusan del Norte',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Field documentation and highlights from Sitio Mantingue, Agusan del Norte.',
    narrative:
      'Ibutang dinhi ang kompletong caption o field narrative para sa Sitio Mantingue, Agusan del Norte.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-norte/sitio-mantingue/1.JPG',
        alt: 'Sitio Mantingue photo 1',
        caption: 'Sitio Mantingue — Photo 1',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-norte/sitio-mantingue/2.JPG',
        alt: 'Sitio Mantingue photo 2',
        caption: 'Sitio Mantingue — Photo 2',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-norte/sitio-mantingue/3.JPG',
        alt: 'Sitio Mantingue photo 3',
        caption: 'Sitio Mantingue — Photo 3',
      },
    ],
  },

  // PROVINCE OF AGUSAN DEL SUR
  {
    id: 'ads-katipunan-1',
    title: 'Brgy. Katipunan Field Documentation',
    province: 'Agusan del Sur',
    lgu: 'Brgy. Katipunan, Agusan del Sur',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Field documentation and highlights from Brgy. Katipunan, Agusan del Sur.',
    narrative:
      'Ibutang dinhi ang kompletong caption o field narrative para sa Brgy. Katipunan.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-sur/brgy-katipunan/1.JPG',
        alt: 'Brgy. Katipunan photo 1',
        caption: 'Brgy. Katipunan — Photo 1',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-sur/brgy-katipunan/2.JPG',
        alt: 'Brgy. Katipunan photo 2',
        caption: 'Brgy. Katipunan — Photo 2',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-sur/brgy-katipunan/3.jpg',
        alt: 'Brgy. Katipunan photo 3',
        caption: 'Brgy. Katipunan — Photo 3',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-sur/brgy-katipunan/4.jpg',
        alt: 'Brgy. Katipunan photo 4',
        caption: 'Brgy. Katipunan — Photo 4',
      },
    ],
  },
  {
    id: 'ads-prosperidad-1',
    title: 'Prosperidad Field Documentation',
    province: 'Agusan del Sur',
    lgu: 'Prosperidad, Agusan del Sur',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Field documentation and highlights from Prosperidad, Agusan del Sur.',
    narrative:
      'Ibutang dinhi ang kompletong caption o field narrative para sa Prosperidad.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-sur/prosperidad/1.jpg',
        alt: 'Prosperidad photo 1',
        caption: 'Prosperidad — Photo 1',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-sur/prosperidad/2.JPG',
        alt: 'Prosperidad photo 2',
        caption: 'Prosperidad — Photo 2',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-sur/prosperidad/3.JPG',
        alt: 'Prosperidad photo 3',
        caption: 'Prosperidad — Photo 3',
      },
    ],
  },

  // BUTUAN CITY
  {
    id: 'bxu-bitan-agan-1',
    title: 'Brgy. Bitan-agan Field Documentation',
    province: 'Butuan City',
    lgu: 'Brgy. Bitan-agan, Butuan City',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Field documentation and highlights from Brgy. Bitan-agan, Butuan City.',
    narrative:
      'Ibutang dinhi ang kompletong caption o field narrative para sa Brgy. Bitan-agan.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/bitan-agan/1.jpg',
        alt: 'Brgy. Bitan-agan photo 1',
        caption: 'Brgy. Bitan-agan — Photo 1',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/bitan-agan/2.jpg',
        alt: 'Brgy. Bitan-agan photo 2',
        caption: 'Brgy. Bitan-agan — Photo 2',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/bitan-agan/SCHOL.jpg',
        alt: 'Brgy. Bitan-agan school photo',
        caption: 'Brgy. Bitan-agan — School Documentation',
      },
    ],
  },
  {
    id: 'bxu-amparo-1',
    title: 'Brgy. Amparo Field Documentation',
    province: 'Butuan City',
    lgu: 'Brgy. Amparo, Butuan City',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Field documentation and highlights from Brgy. Amparo, Butuan City.',
    narrative:
      'Ibutang dinhi ang kompletong caption o field narrative para sa Brgy. Amparo.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/brgy-amparo/1.JPG',
        alt: 'Brgy. Amparo photo 1',
        caption: 'Brgy. Amparo — Photo 1',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/brgy-amparo/2.JPG',
        alt: 'Brgy. Amparo photo 2',
        caption: 'Brgy. Amparo — Photo 2',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/brgy-amparo/3.jpg',
        alt: 'Brgy. Amparo photo 3',
        caption: 'Brgy. Amparo — Photo 3',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/brgy-amparo/4.jpg',
        alt: 'Brgy. Amparo photo 4',
        caption: 'Brgy. Amparo — Photo 4',
      },
    ],
  },
  {
    id: 'bxu-los-angeles-1',
    title: 'Brgy. Los Angeles Field Documentation',
    province: 'Butuan City',
    lgu: 'Brgy. Los Angeles, Butuan City',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Field documentation and highlights from Brgy. Los Angeles, Butuan City.',
    narrative:
      'Ibutang dinhi ang kompletong caption o field narrative para sa Brgy. Los Angeles.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/los-angeles/1.png',
        alt: 'Brgy. Los Angeles photo 1',
        caption: 'Brgy. Los Angeles — Photo 1',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/los-angeles/2.JPG',
        alt: 'Brgy. Los Angeles photo 2',
        caption: 'Brgy. Los Angeles — Photo 2',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/los-angeles/3.JPG',
        alt: 'Brgy. Los Angeles photo 3',
        caption: 'Brgy. Los Angeles — Photo 3',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/los-angeles/4.png',
        alt: 'Brgy. Los Angeles photo 4',
        caption: 'Brgy. Los Angeles — Photo 4',
      },
    ],
  },

  // PROVINCE OF DINAGAT ISLANDS
  {
    id: 'pdi-moleta-1',
    title: 'Dinagat — Brgy. Moleta Field Documentation',
    province: 'Dinagat Islands',
    lgu: 'Brgy. Moleta, Dinagat Islands',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Field documentation from Brgy. Moleta, Dinagat Islands.',
    narrative:
      'Ibutang dinhi ang kompletong caption o field narrative para sa Brgy. Moleta.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/dinagat-islands/dinagat-moleta/1.png',
        alt: 'Brgy. Moleta photo 1',
        caption: 'Brgy. Moleta — Photo 1',
      },
    ],
  },
  {
    id: 'pdi-san-jose-multicab-1',
    title: 'San Jose — Multicab Field Documentation',
    province: 'Dinagat Islands',
    lgu: 'San Jose, Dinagat Islands',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Field documentation from San Jose (Multicab), Dinagat Islands.',
    narrative:
      'Ibutang dinhi ang kompletong caption o field narrative para sa San Jose (Multicab).',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/dinagat-islands/san-jose-multicab/1.png',
        alt: 'San Jose Multicab photo 1',
        caption: 'San Jose (Multicab) — Photo 1',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/dinagat-islands/san-jose-multicab/2.png',
        alt: 'San Jose Multicab photo 2',
        caption: 'San Jose (Multicab) — Photo 2',
      },
    ],
  },
  {
    id: 'pdi-san-jose-1',
    title: 'San Jose Field Documentation',
    province: 'Dinagat Islands',
    lgu: 'San Jose, Dinagat Islands',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Field documentation from San Jose, Dinagat Islands.',
    narrative:
      'Ibutang dinhi ang kompletong caption o field narrative para sa San Jose.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/dinagat-islands/san-jose/1.png',
        alt: 'San Jose photo 1',
        caption: 'San Jose — Photo 1',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/dinagat-islands/san-jose/2.png',
        alt: 'San Jose photo 2',
        caption: 'San Jose — Photo 2',
      },
    ],
  },

  // PROVINCE OF SURIGAO DEL NORTE
  {
    id: 'sdn-carmen-1',
    title: 'Carmen Field Documentation',
    province: 'Surigao del Norte',
    lgu: 'Carmen, Surigao del Norte',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Field documentation from Carmen, Surigao del Norte.',
    narrative:
      'Ibutang dinhi ang kompletong caption o field narrative para sa Carmen.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-norte/carmen/1.png',
        alt: 'Carmen photo 1',
        caption: 'Carmen — Photo 1',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-norte/carmen/2.png',
        alt: 'Carmen photo 2',
        caption: 'Carmen — Photo 2',
      },
    ],
  },
  {
    id: 'sdn-karihatag-1',
    title: 'Brgy. Karihatag Field Documentation',
    province: 'Surigao del Norte',
    lgu: 'Brgy. Karihatag, Surigao del Norte',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Field documentation from Brgy. Karihatag, Surigao del Norte.',
    narrative:
      'Ibutang dinhi ang kompletong caption o field narrative para sa Brgy. Karihatag.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-norte/karihatag/1.png',
        alt: 'Brgy. Karihatag photo 1',
        caption: 'Brgy. Karihatag — Photo 1',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-norte/karihatag/2.png',
        alt: 'Brgy. Karihatag photo 2',
        caption: 'Brgy. Karihatag — Photo 2',
      },
    ],
  },
  {
    id: 'sdn-mapawa-1',
    title: 'Brgy. Mapawa Field Documentation',
    province: 'Surigao del Norte',
    lgu: 'Brgy. Mapawa, Surigao del Norte',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Field documentation from Brgy. Mapawa, Surigao del Norte.',
    narrative:
      'Ibutang dinhi ang kompletong caption o field narrative para sa Brgy. Mapawa.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-norte/mapawa/1.png',
        alt: 'Brgy. Mapawa photo 1',
        caption: 'Brgy. Mapawa — Photo 1',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-norte/mapawa/2.png',
        alt: 'Brgy. Mapawa photo 2',
        caption: 'Brgy. Mapawa — Photo 2',
      },
    ],
  },
  {
    id: 'sdn-nabago-1',
    title: 'Brgy. Nabago Field Documentation',
    province: 'Surigao del Norte',
    lgu: 'Brgy. Nabago, Surigao del Norte',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Field documentation from Brgy. Nabago, Surigao del Norte.',
    narrative:
      'Ibutang dinhi ang kompletong caption o field narrative para sa Brgy. Nabago.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-norte/nabago/1.png',
        alt: 'Brgy. Nabago photo 1',
        caption: 'Brgy. Nabago — Photo 1',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-norte/nabago/2.png',
        alt: 'Brgy. Nabago photo 2',
        caption: 'Brgy. Nabago — Photo 2',
      },
    ],
  },

  // PROVINCE OF SURIGAO DEL SUR
  {
    id: 'sds-barobo-1',
    title: 'Barobo Field Documentation',
    province: 'Surigao del Sur',
    lgu: 'Barobo, Surigao del Sur',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Field documentation from Barobo, Surigao del Sur.',
    narrative:
      'Ibutang dinhi ang kompletong caption o field narrative para sa Barobo, Surigao del Sur.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-sur/barobo/1.png',
        alt: 'Barobo Surigao del Sur photo 1',
        caption: 'Barobo — Photo 1',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-sur/barobo/2.png',
        alt: 'Barobo Surigao del Sur photo 2',
        caption: 'Barobo — Photo 2',
      },
    ],
  },
  {
    id: 'sds-poblacion-1',
    title: 'Brgy. Poblacion Field Documentation',
    province: 'Surigao del Sur',
    lgu: 'Brgy. Poblacion, Surigao del Sur',
    program: 'LGSF / SubayBAYANI',
    dateLabel: '2026 Field Documentation',
    summary: 'Field documentation from Brgy. Poblacion, Surigao del Sur.',
    narrative:
      'Ibutang dinhi ang kompletong caption o field narrative para sa Brgy. Poblacion, Surigao del Sur.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-sur/brgy-poblacion/1.png',
        alt: 'Brgy. Poblacion Surigao del Sur photo 1',
        caption: 'Brgy. Poblacion — Photo 1',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-sur/brgy-poblacion/2.png',
        alt: 'Brgy. Poblacion Surigao del Sur photo 2',
        caption: 'Brgy. Poblacion — Photo 2',
      },
    ],
  },
];

export default function FieldStoriesPage() {
  const [selectedProvince, setSelectedProvince] = useState<string>('All Provinces');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [cardSlideIndex, setCardSlideIndex] = useState<Record<string, number>>({});
  const [activeStoryId, setActiveStoryId] = useState<string | null>(null);
  const [modalSlideIndex, setModalSlideIndex] = useState<number>(0);
  const [brokenKeys, setBrokenKeys] = useState<Record<string, boolean>>({});

  const filteredStories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return FIELD_STORIES.filter((story) => {
      const matchesProvince =
        selectedProvince === 'All Provinces' ||
        story.province.toLowerCase() === selectedProvince.toLowerCase();

      if (!matchesProvince) return false;
      if (!q) return true;

      const photoCaptions = story.photos
        .map((p) => p.caption ?? '')
        .join(' ')
        .toLowerCase();

      return (
        story.title.toLowerCase().includes(q) ||
        story.summary.toLowerCase().includes(q) ||
        story.narrative.toLowerCase().includes(q) ||
        photoCaptions.includes(q) ||
        story.lgu.toLowerCase().includes(q) ||
        story.province.toLowerCase().includes(q) ||
        story.program.toLowerCase().includes(q)
      );
    });
  }, [selectedProvince, searchQuery]);

  const activeStory = useMemo(
    () => FIELD_STORIES.find((s) => s.id === activeStoryId) ?? null,
    [activeStoryId]
  );

  useEffect(() => {
    if (!activeStory) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const total = activeStory.photos.length;
      if (total <= 1) return;
      if (e.key === 'ArrowRight') {
        setModalSlideIndex((prev) => (prev + 1) % total);
      } else if (e.key === 'ArrowLeft') {
        setModalSlideIndex((prev) => (prev - 1 + total) % total);
      } else if (e.key === 'Escape') {
        setActiveStoryId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeStory]);

  const openStoryModal = (story: FieldStory, startIndex = 0) => {
    setActiveStoryId(story.id);
    setModalSlideIndex(startIndex);
  };

  const slideCardPhoto = (
    e: React.MouseEvent,
    storyId: string,
    totalPhotos: number,
    delta: number
  ) => {
    e.stopPropagation();
    if (totalPhotos <= 1) return;
    setCardSlideIndex((prev) => {
      const current = prev[storyId] ?? 0;
      const next = (current + delta + totalPhotos) % totalPhotos;
      return { ...prev, [storyId]: next };
    });
  };

  return (
    <PortalPageShell
      badge="DILG Caraga • PDMU Field Documentation"
      title="Field Stories"
      subtitle="Stories from the ground across Caraga Region XIII — filterable by province with multi-photo slides and captions."
    >
      <div className="space-y-6">
        {/* Filter & Search Bar */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-base font-black text-[#061534]">
                Filter Stories by Province
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Showing {filteredStories.length} of {FIELD_STORIES.length} stories
              </p>
            </div>

            <div className="w-full sm:w-80">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, caption, or LGU..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-900 focus:border-[#061534] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {PROVINCE_FILTERS.map((prov) => {
              const isActive = selectedProvince === prov;
              return (
                <button
                  key={prov}
                  type="button"
                  onClick={() => setSelectedProvince(prov)}
                  className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    isActive
                      ? 'bg-[#061534] text-amber-300 shadow-xs'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {prov}
                </button>
              );
            })}
          </div>
        </section>

        {/* Stories Grid */}
        {filteredStories.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            No field stories found for the selected province or keyword.
          </div>
        ) : (
          <section className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredStories.map((story) => {
              const totalPhotos = story.photos.length;
              const currentIdx =
                totalPhotos > 0 ? (cardSlideIndex[story.id] ?? 0) % totalPhotos : 0;
              const currentPhoto = story.photos[currentIdx];
              const photoKey = `${story.id}-${currentIdx}`;
              const isBroken = !currentPhoto?.src || !!brokenKeys[photoKey];
              const displayCaption =
                currentPhoto?.caption?.trim() ||
                story.summary?.trim() ||
                'No caption available yet.';

              return (
                <article
                  key={story.id}
                  onClick={() => openStoryModal(story, currentIdx)}
                  className="group cursor-pointer flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#061534]/35 hover:shadow-md"
                >
                  <div>
                    {/* Slide Photo Container */}
                    <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-slate-100 bg-slate-900">
                      {!isBroken ? (
                        <img
                          src={currentPhoto.src}
                          alt={currentPhoto.alt}
                          onError={() =>
                            setBrokenKeys((prev) => ({ ...prev, [photoKey]: true }))
                          }
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#061534] to-[#122d66] p-4 text-center text-white">
                          <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                            {story.province}
                          </span>
                          <p className="mt-2 text-xs font-semibold text-slate-200 break-all">
                            {currentPhoto?.src || 'No photo linked'}
                          </p>
                        </div>
                      )}

                      <span className="absolute left-3 top-3 rounded-full bg-[#061534]/90 px-3 py-1 text-[11px] font-bold text-amber-300 backdrop-blur-xs">
                        {story.province}
                      </span>

                      {totalPhotos > 1 && (
                        <>
                          <span className="absolute right-3 top-3 rounded-full bg-slate-950/75 px-2.5 py-0.5 text-[10px] font-bold text-white">
                            {currentIdx + 1} / {totalPhotos}
                          </span>

                          <button
                            type="button"
                            aria-label="Previous photo"
                            onClick={(e) => slideCardPhoto(e, story.id, totalPhotos, -1)}
                            className="cursor-pointer absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-slate-950/70 px-2.5 py-1 text-xs font-bold text-white hover:bg-slate-950"
                          >
                            &lsaquo;
                          </button>

                          <button
                            type="button"
                            aria-label="Next photo"
                            onClick={(e) => slideCardPhoto(e, story.id, totalPhotos, 1)}
                            className="cursor-pointer absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-slate-950/70 px-2.5 py-1 text-xs font-bold text-white hover:bg-slate-950"
                          >
                            &rsaquo;
                          </button>

                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute bottom-2.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5"
                          >
                            {story.photos.map((_, idx) => (
                              <button
                                key={`${story.id}-dot-${idx}`}
                                type="button"
                                aria-label={`Slide ${idx + 1}`}
                                onClick={() =>
                                  setCardSlideIndex((prev) => ({ ...prev, [story.id]: idx }))
                                }
                                className={`cursor-pointer h-1.5 rounded-full transition-all ${
                                  idx === currentIdx
                                    ? 'w-4 bg-amber-300'
                                    : 'w-1.5 bg-white/60 hover:bg-white'
                                }`}
                              />
                            ))}
                          </div>
                        </>
                      )}
                    </div>

                    <div className="p-5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                        <span>{story.program}</span>
                        <span>{story.dateLabel}</span>
                      </div>

                      <h3 className="mt-2 text-base font-black text-[#061534] leading-snug group-hover:text-[#132e6b]">
                        {story.title}
                      </h3>

                      <p className="mt-2 text-xs leading-relaxed text-slate-600 line-clamp-3">
                        {displayCaption}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-slate-100 px-5 py-3.5 flex items-center justify-between text-xs font-bold text-[#061534]">
                    <span>{story.lgu}</span>
                    <span className="text-amber-700 group-hover:translate-x-0.5 transition-transform">
                      Read Story &rarr;
                    </span>
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {/* Story Modal with Slide View & Caption */}
        {activeStory && (
          <div
            onClick={() => setActiveStoryId(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          >
            {(() => {
              const total = activeStory.photos.length;
              const idx = total > 0 ? modalSlideIndex % total : 0;
              const photo = activeStory.photos[idx];
              const photoKey = `${activeStory.id}-${idx}`;
              const isBroken = !photo?.src || !!brokenKeys[photoKey];
              const activeCaption =
                photo?.caption?.trim() ||
                activeStory.summary?.trim() ||
                'No caption available yet.';

              return (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl"
                >
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-900">
                    {!isBroken ? (
                      <img
                        src={photo.src}
                        alt={photo.alt}
                        onError={() =>
                          setBrokenKeys((prev) => ({ ...prev, [photoKey]: true }))
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#061534] to-[#122d66] p-6 text-center text-white">
                        <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-3 py-1 text-xs font-bold text-amber-300">
                          {activeStory.province}
                        </span>
                        <p className="mt-3 text-sm font-semibold text-slate-200 break-all">
                          {photo?.src || 'No photo linked'}
                        </p>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setActiveStoryId(null)}
                      className="cursor-pointer absolute right-3 top-3 rounded-full bg-slate-950/80 px-3 py-1 text-xs font-bold text-white hover:bg-slate-950"
                    >
                      Close &times;
                    </button>

                    {total > 1 && (
                      <>
                        <span className="absolute left-3 top-3 rounded-full bg-slate-950/75 px-3 py-1 text-xs font-bold text-white">
                          Photo {idx + 1} of {total}
                        </span>

                        <button
                          type="button"
                          aria-label="Previous slide"
                          onClick={() =>
                            setModalSlideIndex((prev) => (prev - 1 + total) % total)
                          }
                          className="cursor-pointer absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-slate-950/75 px-3 py-1.5 text-sm font-bold text-white hover:bg-slate-950"
                        >
                          &lsaquo;
                        </button>

                        <button
                          type="button"
                          aria-label="Next slide"
                          onClick={() =>
                            setModalSlideIndex((prev) => (prev + 1) % total)
                          }
                          className="cursor-pointer absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-slate-950/75 px-3 py-1.5 text-sm font-bold text-white hover:bg-slate-950"
                        >
                          &rsaquo;
                        </button>
                      </>
                    )}
                  </div>

                  {/* Thumbnails if more than 1 photo */}
                  {total > 1 && (
                    <div className="flex gap-2 overflow-x-auto border-b border-slate-100 bg-slate-50 px-6 py-3">
                      {activeStory.photos.map((thumb, tIdx) => {
                        const tKey = `${activeStory.id}-${tIdx}`;
                        const tBroken = !thumb.src || !!brokenKeys[tKey];
                        return (
                          <button
                            key={tKey}
                            type="button"
                            onClick={() => setModalSlideIndex(tIdx)}
                            className={`cursor-pointer relative h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                              tIdx === idx
                                ? 'border-[#061534] ring-2 ring-amber-300'
                                : 'border-transparent opacity-70 hover:opacity-100'
                            }`}
                          >
                            {!tBroken ? (
                              <img
                                src={thumb.src}
                                alt={thumb.alt}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center bg-[#061534] text-[10px] font-bold text-amber-300">
                                #{tIdx + 1}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="p-6 space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                      <span className="rounded-full bg-amber-100 px-3 py-0.5 text-amber-950">
                        {activeStory.province}
                      </span>
                      <span className="text-slate-500">
                        {activeStory.lgu} &bull; {activeStory.program}
                      </span>
                    </div>

                    <h3 className="text-xl font-black text-[#061534] leading-snug">
                      {activeStory.title}
                    </h3>

                    <p className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs font-semibold text-slate-800">
                      {activeCaption}
                    </p>

                    <p className="text-sm leading-relaxed text-slate-600">
                      {activeStory.narrative}
                    </p>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>
    </PortalPageShell>
  );
}
