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
    id: 'adn-kitcharao-1',
    title: 'Flowing Hope, Streams of Change: Level III Water Supply System in Brgy. Crossing, Kitcharao',
    province: 'Agusan del Norte',
    lgu: 'Brgy. Crossing, Kitcharao, Agusan del Norte',
    program: 'FY 2024 LGSF - SAFPB',
    dateLabel: 'LAMPUS 2.0 Field Documentation',
    summary:
      'Construction of Level III Water Supply System in Barangay Crossing, Kitcharao, Agusan del Norte bringing clean and reliable water to households.',
    narrative:
      'For every household, water is more than a daily necessity. It is a source of life, health, comfort, and hope. It flows through the simple routines of preparing meals, maintaining cleanliness, caring for children, and keeping families healthy. Yet, when access to a reliable water supply is limited, even the most ordinary tasks can become burdensome. In Barangay Crossing, Kitcharao, Agusan del Norte, the construction of the Level III Water Supply System represents a meaningful step toward making this essential resource more accessible to the community. Beyond the infrastructure itself, the project symbolizes the promise of a better and healthier way of life for families who depend on a dependable source of water for their daily needs. As water flows through the system, so does the hope for a healthier and more comfortable future for Barangay Crossing. Each drop represents the importance of responsive governance, collective responsibility, and the belief that every community deserves access to the essentials of a dignified life. The most significant change is not simply the presence of a water supply system, but the promise of a community where access to water can bring greater comfort, health, and hope to every household.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-norte/kitcharao/1.JPG',
        alt: 'Kitcharao Level III Water Supply System photo 1',
        caption: 'Level III Water Supply System — Brgy. Crossing, Kitcharao, Agusan del Norte (Photo 1)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-norte/kitcharao/2.JPG',
        alt: 'Kitcharao Level III Water Supply System photo 2',
        caption: 'Level III Water Supply System — Brgy. Crossing, Kitcharao, Agusan del Norte (Photo 2)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-norte/kitcharao/3.JPG',
        alt: 'Kitcharao Level III Water Supply System photo 3',
        caption: 'Level III Water Supply System — Brgy. Crossing, Kitcharao, Agusan del Norte (Photo 3)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-norte/kitcharao/4.JPG',
        alt: 'Kitcharao Level III Water Supply System photo 4',
        caption: 'Level III Water Supply System — Brgy. Crossing, Kitcharao, Agusan del Norte (Photo 4)',
      },
    ],
  },
  {
    id: 'adn-poblacion-1',
    title: 'Powering Progress, Empowering Lives: Rural Electrification in Brgy. Poblacion I, Santiago',
    province: 'Agusan del Norte',
    lgu: 'Brgy. Poblacion I, Santiago, Agusan del Norte',
    program: 'FY 2025 LGSF - SBDP',
    dateLabel: 'LAMPUS 2.0 Field Documentation',
    summary:
      'Rural Electrification of Barangay Poblacion I, Santiago, Agusan del Norte lighting up streets and creating new opportunities for families.',
    narrative:
      'When evening falls, a light turning on inside a home may seem like an ordinary occurrence. Yet, for communities working toward more reliable access to electricity, that simple glow can represent something much greater: opportunity, security, and the possibility of a better tomorrow. In Barangay Poblacion I, the story of rural electrification is a story of possibilities. It reminds us that development is not measured solely by the facilities constructed or the resources invested, but by the opportunities those investments can help create for the people they serve. As homes become brighter, so does the vision of a community moving forward—one where families can pursue their aspirations with greater confidence and where the promise of progress reaches beyond the infrastructure itself.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-norte/brgy-poblacion/1.jpg',
        alt: 'Brgy. Poblacion I Santiago rural electrification photo 1',
        caption: 'Rural Electrification — Brgy. Poblacion I, Santiago, Agusan del Norte (Photo 1)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-norte/brgy-poblacion/2.JPG',
        alt: 'Brgy. Poblacion I Santiago rural electrification photo 2',
        caption: 'Rural Electrification — Brgy. Poblacion I, Santiago, Agusan del Norte (Photo 2)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-norte/brgy-poblacion/3.JPG',
        alt: 'Brgy. Poblacion I Santiago rural electrification photo 3',
        caption: 'Rural Electrification — Brgy. Poblacion I, Santiago, Agusan del Norte (Photo 3)',
      },
    ],
  },
  {
    id: 'adn-sitio-mantingue-1',
    title: 'Pathways to Progress: Sitio Matingue Road to Montegrande Connecting to National Road Jct. Santiago',
    province: 'Agusan del Norte',
    lgu: 'Sitio Matingue & Montegrande, Santiago, Agusan del Norte',
    program: 'FY 2022 RAPID Growth FMI',
    dateLabel: 'LAMPUS 2.0 Field Documentation',
    summary:
      'Rehab/Improvement of Sitio Matingue Road to Montegrande Connecting to National Road Jct. Santiago enhancing mobility and access to services.',
    narrative:
      'Every road leads somewhere. For rural communities, however, a road can mean far more than a route from one place to another. It can be the connection between a farmer and the market, a student and the classroom, a family and essential services, and a community and the opportunities that lie beyond its boundaries. For the residents of Sitio Matingue and Montegrande in Santiago, Agusan del Norte, the rehabilitation and improvement of the connecting road to the national road junction represents an important investment in mobility and community development. It serves as a pathway toward greater accessibility and potential growth. Its impact will ultimately be reflected in the experiences of the people who use it—in the goods they transport, the services they reach, and the opportunities they pursue. The project reminds us that progress is often built one connection at a time. A road may begin as a physical structure, but its lasting value emerges through the lives it touches and the possibilities it opens. The most significant change is a community brought closer to opportunity—a road that does more than connect destinations, but helps connect people to better possibilities for their future.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-norte/sitio-mantingue/1.JPG',
        alt: 'Sitio Matingue road rehabilitation photo 1',
        caption: 'Sitio Matingue Road to Montegrande — Santiago, Agusan del Norte (Photo 1)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-norte/sitio-mantingue/2.JPG',
        alt: 'Sitio Matingue road rehabilitation photo 2',
        caption: 'Sitio Matingue Road to Montegrande — Santiago, Agusan del Norte (Photo 2)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-norte/sitio-mantingue/3.JPG',
        alt: 'Sitio Matingue road rehabilitation photo 3',
        caption: 'Sitio Matingue Road to Montegrande — Santiago, Agusan del Norte (Photo 3)',
      },
    ],
  },

  // PROVINCE OF AGUSAN DEL SUR
  {
    id: 'ads-katipunan-1',
    title: 'Beyond Every Drop: Restoring Dignity and Hope in Brgy. Katipunan, Veruela',
    province: 'Agusan del Sur',
    lgu: 'Brgy. Katipunan, Veruela, Agusan del Sur',
    program: 'FY 2023 LGSF - SBDP',
    dateLabel: 'LAMPUS 2.0 Field Documentation',
    summary:
      'Rehabilitation/Improvement of Potable Water System in Brgy. Katipunan, Veruela, Agusan del Sur providing safe and accessible water.',
    narrative:
      'Long before dawn, the residents of Barangay Katipunan in Veruela, Agusan del Sur, used to begin their days carrying heavy pails across long paths just to secure water for their basic needs. Families relied on unprotected, inconsistent sources, constantly worrying about waterborne illnesses and spending precious hours gathering a resource that every household should easily have. The implementation of the Rehabilitation/Improvement of Potable Water System in Brgy. Katipunan brought an end to those daily struggles, replacing uncertainty with a reliable, clean, and modern water system directly accessible to the community. What truly transforms daily life in Barangay Katipunan is the overwhelming wave of relief, joy, and comfort that now touches the heart of every family. Mothers who once stayed awake at night worrying about waterborne sicknesses now smile with deep gratitude as their children drink pure, clean water straight from the tap. Exhausting daily chores have turned into moments of easy connection, where laughter fills the home instead of tired sighs, and children carry schoolbags instead of heavy water containers. By bringing safe water directly into their lives, this project did far more than repair a system—it brought health, dignity, and a profound reassurance to a community that now feels deeply cared for and protected.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-sur/brgy-katipunan/1.JPG',
        alt: 'Brgy. Katipunan Veruela potable water system photo 1',
        caption: 'Potable Water System — Brgy. Katipunan, Veruela, Agusan del Sur (Photo 1)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-sur/brgy-katipunan/2.JPG',
        alt: 'Brgy. Katipunan Veruela potable water system photo 2',
        caption: 'Potable Water System — Brgy. Katipunan, Veruela, Agusan del Sur (Photo 2)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-sur/brgy-katipunan/3.jpg',
        alt: 'Brgy. Katipunan Veruela potable water system photo 3',
        caption: 'Potable Water System — Brgy. Katipunan, Veruela, Agusan del Sur (Photo 3)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-sur/brgy-katipunan/4.jpg',
        alt: 'Brgy. Katipunan Veruela potable water system photo 4',
        caption: 'Potable Water System — Brgy. Katipunan, Veruela, Agusan del Sur (Photo 4)',
      },
    ],
  },
  {
    id: 'ads-prosperidad-1',
    title: 'Lifeline on Wheels: Bringing Hope to Prosperidad via Ambulance Turnover',
    province: 'Agusan del Sur',
    lgu: 'Municipality of Prosperidad, Agusan del Sur',
    program: 'FY 2023 LGSF - FALGU',
    dateLabel: 'LAMPUS 2.0 Field Documentation',
    summary:
      'Purchase of Vehicle - Ambulance in the Municipality of Prosperidad, Agusan del Sur strengthening emergency medical response.',
    narrative:
      'Emergency medical crises once brought overwhelming anxiety to the families of Prosperidad, Agusan del Sur, who often faced harrowing delays trying to secure reliable transport during critical moments. In a municipality where distance to life-saving healthcare can mean everything, medical emergencies meant desperate searches for rides or enduring long, agonizing waits while precious minutes slipped away. The turnover of the Purchase of Vehicle - Ambulance for the Municipality of Prosperidad marked a life-saving turning point, equipping the community with a fully prepared, dedicated emergency response vehicle ready to act the moment help is called. Reassurance and peace of mind now rest gently in the hearts of residents, knowing that compassionate care is never out of reach. Expectant mothers, elderly grandparents, and critically ill loved ones are no longer left feeling helpless in their moments of greatest vulnerability; instead, they are cradled in safety as swift, professional care comes directly to their doorsteps. More than a modern vehicle on the road, this ambulance represents a promise of hope and protection—a physical reminder to the people of Prosperidad that their lives, health, and well-being are cherished and fiercely guarded.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-sur/prosperidad/1.jpg',
        alt: 'Prosperidad ambulance turnover photo 1',
        caption: 'Ambulance Turnover — Municipality of Prosperidad, Agusan del Sur (Photo 1)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-sur/prosperidad/2.JPG',
        alt: 'Prosperidad ambulance turnover photo 2',
        caption: 'Ambulance Turnover — Municipality of Prosperidad, Agusan del Sur (Photo 2)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/agusan-del-sur/prosperidad/3.JPG',
        alt: 'Prosperidad ambulance turnover photo 3',
        caption: 'Ambulance Turnover — Municipality of Prosperidad, Agusan del Sur (Photo 3)',
      },
    ],
  },

  // BUTUAN CITY
  {
    id: 'bxu-bitan-agan-1',
    title: 'Constructing Hope, Shaping Future: School Building in Barangay Bitan-agan (Cluster I)',
    province: 'Butuan City',
    lgu: 'Barangay Bitan-agan, Butuan City',
    program: 'FY 2021 LGSF - SBDP',
    dateLabel: 'LAMPUS 2.0 Field Documentation',
    summary:
      'Construction of School Building in Barangay Bitan-agan (Cluster I) providing a safe and resilient learning space for students.',
    narrative:
      'For years, the children of Barangay Bitan-agan faced the daily challenge of learning in overcrowded, makeshift classrooms that struggled to offer a safe and steady environment. Limited structural capacity and inadequate facilities made it difficult for teachers to deliver effective lessons and leave students vulnerable during severe weather. The rollout of the Construction of School Building in Barangay Bitan-agan (Cluster I) marked a pivotal turning point for the community. By replacing aging infrastructure with a newly built, modern, and disaster-resilient educational facility, the project directly addressed long-standing classroom shortages and established a secure foundation for learning. The most significant change brought by this project is not found in the concrete walls or sturdy roofs, but in the newfound hope glowing in the eyes of Bitan-agan’s children and parents. Young learners step into warm, brightly lit classrooms where rain no longer drips onto their notebooks and overcrowded desks are a thing of the past, sparking a joyful enthusiasm for coming to school every morning. Heartfelt relief fills the mothers and fathers who watch their children walk into a safe, beautiful environment, finally free from the worry that used to weigh on their hearts. This school building has transformed from a mere physical structure into a sanctuary of dreams, a place where teachers can nurture young minds with pride, and a whole community is reminded that their children’s futures are deeply valued and brightly cherished.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/bitan-agan/1.jpg',
        alt: 'Brgy. Bitan-agan school building photo 1',
        caption: 'School Building (Cluster I) — Barangay Bitan-agan, Butuan City (Photo 1)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/bitan-agan/2.jpg',
        alt: 'Brgy. Bitan-agan school building photo 2',
        caption: 'School Building (Cluster I) — Barangay Bitan-agan, Butuan City (Photo 2)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/bitan-agan/SCHOL.jpg',
        alt: 'Brgy. Bitan-agan school documentation photo',
        caption: 'School Building (Cluster I) — Barangay Bitan-agan, Butuan City (School Documentation)',
      },
    ],
  },
  {
    id: 'bxu-amparo-1',
    title: 'From Muddy Trails to Brighter Tomorrows: Farm-to-Market Road in Brgy. Amparo',
    province: 'Butuan City',
    lgu: 'Brgy. Amparo, Butuan City',
    program: 'FY 2022 LGSF - SBDP',
    dateLabel: 'LAMPUS 2.0 Field Documentation',
    summary:
      'Upgrading of Farm-to-Market Road in Brgy. Amparo, Butuan City connecting agricultural areas to markets and improving transport.',
    narrative:
      'For years, the hardworking farmers of Barangay Amparo carried a heavy burden along with their harvests. Navigating narrow, muddy trails and rutted dirt roads, every trip to the market was an agonizing gamble against unpredictable weather, where a sudden downpour could ruin days of labor in an instant. The completion of the Upgrading of Farm-to-Market Road in Brgy. Amparo, Butuan City transformed this reality, replacing treacherous paths with a smooth, concrete lifeline that directly connects rural fields to thriving trade centers. The most significant change, however, goes far beyond easier transportation—it is the restoration of dignity, security, and hope for entire families. Farmers now transport their crops with pride, keeping more of their hard-earned income instead of losing it to spoiled produce or high transport costs, while parents sleep easier knowing emergency vehicles can finally reach their doorsteps. Children walk safely to school without trudging through knee-deep mud, carrying big dreams on a path that once held them back. More than a paved strip of land, this upgraded road has breathed new life into Barangay Amparo, weaving a stronger, brighter future for a community that now feels truly seen and supported.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/brgy-amparo/1.JPG',
        alt: 'Brgy. Amparo farm-to-market road photo 1',
        caption: 'Farm-to-Market Road Upgrading — Brgy. Amparo, Butuan City (Photo 1)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/brgy-amparo/2.JPG',
        alt: 'Brgy. Amparo farm-to-market road photo 2',
        caption: 'Farm-to-Market Road Upgrading — Brgy. Amparo, Butuan City (Photo 2)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/brgy-amparo/3.jpg',
        alt: 'Brgy. Amparo farm-to-market road photo 3',
        caption: 'Farm-to-Market Road Upgrading — Brgy. Amparo, Butuan City (Photo 3)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/brgy-amparo/4.jpg',
        alt: 'Brgy. Amparo farm-to-market road photo 4',
        caption: 'Farm-to-Market Road Upgrading — Brgy. Amparo, Butuan City (Photo 4)',
      },
    ],
  },
  {
    id: 'bxu-los-angeles-1',
    title: 'Harvesting Progress, Paving Prosperity: Farm-to-Market Road in Brgy. Los Angeles',
    province: 'Butuan City',
    lgu: 'Brgy. Los Angeles, Butuan City',
    program: 'FY 2022 LGSF - SBDP',
    dateLabel: 'LAMPUS 2.0 Field Documentation',
    summary:
      'Upgrading of Farm-to-Market Road in Brgy. Los Angeles providing a durable concrete route for farmers, students, and health workers.',
    narrative:
      'Generations of farming families in Barangay Los Angeles carried the heavy burden of isolated, unpaved terrain every single day. Harvest seasons meant battling treacherous, muddy trails where heavily loaded tricycles and handcarts slipped and stalled, often turning hours of backbreaking labor into spoiled produce and lost income. The completion of the Upgrading of Farm-to-Market Road in Brgy. Los Angeles paved away those long-standing burdens, replacing unstable dirt paths with a smooth, durable concrete roadway that seamlessly connects rural fields to thriving market hubs. The true impact of this project lies in the renewed dignity and optimism it has brought to everyday life in the barangay. Beyond reducing transit times and transport costs for local farmers, the newly paved road acts as a vital lifeline—ensuring children walk safely to school, health workers promptly reach residents in times of need, and families no longer feel isolated during heavy rains. Where hardship and uncertainty once ruled the journey, Barangay Los Angeles now walks a concrete path paved with security, pride, and promising opportunities for generations to come.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/los-angeles/1.png',
        alt: 'Brgy. Los Angeles farm-to-market road photo 1',
        caption: 'Farm-to-Market Road Upgrading — Brgy. Los Angeles, Butuan City (Photo 1)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/los-angeles/2.JPG',
        alt: 'Brgy. Los Angeles farm-to-market road photo 2',
        caption: 'Farm-to-Market Road Upgrading — Brgy. Los Angeles, Butuan City (Photo 2)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/los-angeles/3.JPG',
        alt: 'Brgy. Los Angeles farm-to-market road photo 3',
        caption: 'Farm-to-Market Road Upgrading — Brgy. Los Angeles, Butuan City (Photo 3)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/butuan-city/los-angeles/4.png',
        alt: 'Brgy. Los Angeles farm-to-market road photo 4',
        caption: 'Farm-to-Market Road Upgrading — Brgy. Los Angeles, Butuan City (Photo 4)',
      },
    ],
  },

  // PROVINCE OF DINAGAT ISLANDS
  {
    id: 'pdi-moleta-1',
    title: 'Connecting Communities, Accelerating Progress: Improvement/Widening of Moleta Boulevard',
    province: 'Dinagat Islands',
    lgu: 'Brgy. Moleta, Dinagat Islands',
    program: 'FY 2022 LGSF - Growth Equity Fund',
    dateLabel: 'LAMPUS 2.0 Field Documentation',
    summary:
      'Improvement/Widening of Moleta Boulevard easing traffic congestion and supporting safer travel and local commerce.',
    narrative:
      'For decades, narrow lanes and constant congestion along Moleta Boulevard created a daily bottleneck, testing the patience of commuters and slowing down local commerce. Drivers navigated tight spaces with heightened caution, while pedestrians walked along crowded edges, turning routine travel through the area into an exhausting and stressful journey. The completion of the Improvement/Widening of Moleta Boulevard dramatically transformed this vital thoroughfare, expanding the roadway into a spacious, well-paved avenue built to accommodate growing traffic with ease. A newfound sense of freedom, safety, and pride now flows through the community with every journey made along the widened boulevard. Commuters enjoy smoother, faster travel without the lingering frustration of gridlock, while local business owners welcome a vibrant surge in customer foot traffic and trade. Far more than a simple road expansion, the renewed Moleta Boulevard stands as a dynamic symbol of local progress—paving a safer, brighter and more connected path forward for everyone who travels through the heart of the city.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/dinagat-islands/dinagat-moleta/1.png',
        alt: 'Improvement/Widening of Moleta Boulevard photo 1',
        caption: 'Improvement/Widening of Moleta Boulevard — Brgy. Moleta, Dinagat Islands (Photo 1)',
      },
    ],
  },
  {
    id: 'pdi-san-jose-multicab-1',
    title: 'Wheels of Hope, Heart of Service: Multi-Cab Vehicle Turnover in San Jose',
    province: 'Dinagat Islands',
    lgu: 'Municipality of San Jose, Dinagat Islands',
    program: 'FY 2022 LGSF - FALGU',
    dateLabel: 'LAMPUS 2.0 Field Documentation',
    summary:
      'Turnover of One (1) unit of Multi-Cab Vehicle in San Jose supporting daily municipal operations, deliveries, and outreach.',
    narrative:
      'Daily logistical hurdles once plagued the residents and local workers of San Jose whenever community tasks, local deliveries, or urgent field visits required transport. Without a dedicated, versatile service vehicle, simple errands and community outreach programs often suffered from frustrating delays, relying on available private rides or waiting for vehicle availability from neighboring areas. The turnover of One (1) Unit of Multi-Cab Vehicle in San Jose brought a practical and immediate solution, providing the town with a dependable, light-utility transport ready to serve at a moment’s notice. A deep sense of convenience, efficiency, and collective relief now moves through the municipality as local operations run smoothly every day. Field personnel can swiftly reach surrounding neighborhoods to deliver essential goods, conduct health and social services, and respond to local needs with ease and pride. More than just a practical piece of machinery, this multi-cab vehicle serves as a mobile symbol of care and reliability—ensuring that assistance, resources, and public service are always within quick reach for every resident of San Jose.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/dinagat-islands/san-jose-multicab/1.png',
        alt: 'San Jose multi-cab vehicle photo 1',
        caption: 'One (1) Unit Multi-Cab Vehicle Turnover — San Jose, Dinagat Islands (Photo 1)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/dinagat-islands/san-jose-multicab/2.png',
        alt: 'San Jose multi-cab vehicle photo 2',
        caption: 'One (1) Unit Multi-Cab Vehicle Turnover — San Jose, Dinagat Islands (Photo 2)',
      },
    ],
  },
  {
    id: 'pdi-san-jose-1',
    title: 'San Jose Aglow: A Story of Light and Progress via Solar Street Lighting System',
    province: 'Dinagat Islands',
    lgu: 'Municipality of San Jose, Dinagat Islands',
    program: 'FY 2021 LGSF - FALGU',
    dateLabel: 'LAMPUS 2.0 Field Documentation',
    summary:
      'Purchase and Installation of Solar Street Lighting System in Municipality of San Jose brightening streets and enhancing evening safety.',
    narrative:
      'As night fell over the Municipality of San Jose, once-busy streets used to fade into deep shadow, leaving residents navigating dark, quiet roads with caution. Commuters, workers, and families walking home after a long day faced constant worry, while the darkness kept neighbors indoors and limited evening activity across the town. The implementation of the Purchase and Installation of Solar Street Lighting System in the Municipality of San Jose brought an end to those dim nights, turning dark pathways into brightly lit corridors powered by clean energy. Warmth, safety, and a renewed sense of community now glow brightly throughout the town as evening approaches. Parents watch with calm hearts as their children play safely under the bright solar lamps, workers walk home with confidence, and local vendors proudly keep their doors open longer into the evening. By filling the streets with dependable light, this project built far more than modern infrastructure—it banished fear from the night, brought neighbors together outside their homes, and illuminated a safer, more vibrant future for everyone in San Jose.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/dinagat-islands/san-jose/1.png',
        alt: 'San Jose solar street lighting photo 1',
        caption: 'Solar Street Lighting System — Municipality of San Jose, Dinagat Islands (Photo 1)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/dinagat-islands/san-jose/2.png',
        alt: 'San Jose solar street lighting photo 2',
        caption: 'Solar Street Lighting System — Municipality of San Jose, Dinagat Islands (Photo 2)',
      },
    ],
  },

  // PROVINCE OF SURIGAO DEL NORTE
  {
    id: 'sdn-carmen-1',
    title: 'Beyond Bricks and Walls, Building Futures: Multi-Purpose Building in Del Carmen NHS',
    province: 'Surigao del Norte',
    lgu: 'Barangay Del Carmen, Municipality of Del Carmen, Surigao del Norte',
    program: 'FY 2024 LGSF - FALGU',
    dateLabel: 'LAMPUS 2.0 Field Documentation',
    summary:
      'Construction of multi-purpose building in Del Carmen National High School, Barangay Del Carmen, Surigao del Norte providing a dedicated venue for school and community activities.',
    narrative:
      'For many years, students, teachers, and the surrounding community of Barangay Del Carmen in the Municipality of Del Carmen, Surigao del Norte shared a common dream—a safe and welcoming space where learning, leadership, and community life could flourish. Yet without a dedicated venue, that dream remained out of reach. Flag ceremonies, recognition programs, student leadership training, parent meetings, and co-curricular activities were often held in open spaces, leaving participants exposed to extreme heat or sudden rainfall. At times, activities were conducted in an improvised functional hall with a low ceiling and little to no ventilation. Important school and community events were frequently interrupted, postponed, or relocated, limiting opportunities for learning, participation, and meaningful engagement. Recognizing this long-standing aspiration, the Municipality of Del Carmen implemented the Construction of the Multi-Purpose Building at Del Carmen National High School through the Fiscal Year 2024 Local Government Support Fund – Financial Assistance to Local Government Units (LGSF-FALGU) with an allocation of ₱10,000,000.00. More than addressing an infrastructure gap, the project fulfilled a shared dream of creating a permanent space where students could learn, teachers could teach with confidence, and the community could come together.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-norte/carmen/1.png',
        alt: 'Del Carmen National High School multi-purpose building photo 1',
        caption: 'Multi-Purpose Building at Del Carmen NHS — Barangay Del Carmen, Surigao del Norte (Photo 1)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-norte/carmen/2.png',
        alt: 'Del Carmen National High School multi-purpose building photo 2',
        caption: 'Multi-Purpose Building at Del Carmen NHS — Barangay Del Carmen, Surigao del Norte (Photo 2)',
      },
    ],
  },
  {
    id: 'sdn-karihatag-1',
    title: 'Brighter Horizons, Empowering Communities: Solar Electrification in Barangay Karihatag',
    province: 'Surigao del Norte',
    lgu: 'Barangay Karihatag, Surigao del Norte',
    program: 'FY 2024 LGSF - SBDP',
    dateLabel: 'LAMPUS 2.0 Field Documentation',
    summary:
      'Renewable Energy based Electrification (Solar Electrification) in Barangay Karihatag lighting homes and supporting evening study and livelihoods.',
    narrative:
      'For years, when the sun dipped below the horizon in Barangay Karihatag, darkness settled over homes, bringing daily routines to a quiet halt. Children struggled to read by the dim, flickering flame of kerosene lamps that filled small rooms with harmful smoke, while families lived in constant isolation from basic modern conveniences. The arrival of the Renewable Energy-based Electrification (Solar Electrification) Project broke through those long nights, replacing shadows and uncertainty with clean, reliable solar power that now lights up the entire community. What truly shines through this transformation is the overwhelming warmth, safety, and newfound optimism radiating across Barangay Karihatag. Evening hours are no longer defined by darkness, but by the joyful sight of children studying comfortably under bright lights, mothers preparing meals with ease, and families gathering together without fear of fire hazards or expensive fuel costs. By harnessing the sun to illuminate lives, this project did far more than bring electricity to a remote barangay—it sparked dignity, empowered young dreams, and gave every household a brighter, safer place to call home.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-norte/karihatag/1.png',
        alt: 'Barangay Karihatag solar electrification photo 1',
        caption: 'Solar Electrification — Barangay Karihatag, Surigao del Norte (Photo 1)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-norte/karihatag/2.png',
        alt: 'Barangay Karihatag solar electrification photo 2',
        caption: 'Solar Electrification — Barangay Karihatag, Surigao del Norte (Photo 2)',
      },
    ],
  },
  {
    id: 'sdn-mapawa-1',
    title: 'The Road That Brings Progress Home: Farm-to-Market Road in Barangay Mapawa, Surigao City (Phase I)',
    province: 'Surigao del Norte',
    lgu: 'Barangay Mapawa, City of Surigao, Surigao del Norte',
    program: 'FY 2024 LGSF - FALGU',
    dateLabel: 'LAMPUS 2.0 Field Documentation',
    summary:
      'Construction of Farm-to-Market Road in Barangay Mapawa, City of Surigao (Phase I) connecting an agricultural community to markets and services.',
    narrative:
      'For the residents of Barangay Mapawa, a far-flung agricultural community in Surigao City, distance has always meant more than kilometers—it has meant isolation, limited opportunities, and constant uncertainty. For years, residents traversed an unpaved, rocky, and muddy road that made even the simplest daily activities a challenge. During heavy rains, the road became nearly impassable, preventing farmers from bringing their produce to market, delaying students and workers on their daily commute, and hindering emergency vehicles from reaching those in urgent need of medical assistance. The tide turned with the completion of the 481-meter concrete farm-to-market road, shattering the isolation that once held the community back. Today, the paralyzing mud is gone—replaced by a safe, smooth lifeline where farmers transport their harvests with dignity and pride, emergency vehicles reach doorsteps in life-saving time, and children walk safely toward a brighter future. Far more than a strip of concrete, this road has restored faith, saved lives, and opened an unshakeable path to progress and hope for Barangay Mapawa.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-norte/mapawa/1.png',
        alt: 'Barangay Mapawa farm-to-market road Surigao City photo 1',
        caption: 'Farm-to-Market Road (Phase I) — Barangay Mapawa, City of Surigao (Photo 1)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-norte/mapawa/2.png',
        alt: 'Barangay Mapawa farm-to-market road Surigao City photo 2',
        caption: 'Farm-to-Market Road (Phase I) — Barangay Mapawa, City of Surigao (Photo 2)',
      },
    ],
  },
  {
    id: 'sdn-nabago-1',
    title: 'A Drop of Hope, a Lifetime of Change: Water Supply and Sanitation Project in Barangay Nabago, Surigao City',
    province: 'Surigao del Norte',
    lgu: 'Sitio Villamonte, Barangay Nabago, City of Surigao, Surigao del Norte',
    program: 'FY 2024 LGSF - FALGU',
    dateLabel: 'LAMPUS 2.0 Field Documentation',
    summary:
      'Construction of Water Supply and Sanitation Project in Barangay Nabago, City of Surigao bringing clean water to 325 households in Sitio Villamonte.',
    narrative:
      'Separated from the mainland, the island community of Sitio Villamonte, Barangay Nabago, endured years of severe water scarcity. For senior citizen Primo Resma, fetching water meant a two-hour journey by boat or over rough trails, waiting in exhausting lines, and manually hauling seven heavy containers just to sustain his family for three days. For Tatay Primo and his neighbors, daily life was a relentless test of patience and physical endurance just to secure a basic necessity. The turning point came with the implementation of the Level III Potable Water System, bringing clean, reliable water directly to 325 households. Managed sustainably by the community’s new Barangay Water and Sanitation Association (BWaSa), the project freed Tatay Primo from decades of backbreaking labor. No longer forced to bend over for hours or haul heavy containers, he and the people of Sitio Villamonte now enjoy clean water at their fingertips, a life-changing relief that turned years of struggle into a story of a burden finally lifted.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-norte/nabago/1.png',
        alt: 'Barangay Nabago water supply and sanitation project photo 1',
        caption: 'Water Supply & Sanitation Project — Barangay Nabago, City of Surigao (Photo 1)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-norte/nabago/2.png',
        alt: 'Barangay Nabago water supply and sanitation project photo 2',
        caption: 'Water Supply & Sanitation Project — Barangay Nabago, City of Surigao (Photo 2)',
      },
    ],
  },

  // PROVINCE OF SURIGAO DEL SUR
  {
    id: 'sds-barobo-1',
    title: 'Bridging Dreams, Connecting Lives: Bridge at Barangay Tambis, Barobo, Surigao del Sur',
    province: 'Surigao del Sur',
    lgu: 'Barangay Tambis, Barobo, Surigao del Sur',
    program: 'FY 2021 LGSF - FALGU',
    dateLabel: 'LAMPUS 2.0 Field Documentation',
    summary:
      'Construction of Bridge at Barangay Tambis, Barobo, Surigao del Sur ensuring safe year-round river crossings for residents, students, and farmers.',
    narrative:
      'Swollen river currents once cut off the families of Barangay Tambis, Barobo, Surigao del Sur, from the surrounding towns whenever severe rains poured down. Crossing on makeshift wooden planks or wading through unpredictable waters was a terrifying daily risk for parents sending their children to school and farmers trying to bring their harvests to market. The completion of the Construction of Bridge at Barangay Tambis, Barobo, Surigao del Sur brought an end to those dangerous crossings, establishing a strong, disaster-resilient structure that keeps the community safely connected in any weather. A profound feeling of security, relief, and joy now settles across the barangay as residents cross the river with total peace of mind. Children run across the sturdy bridge with wide smiles, their school shoes staying dry, while parents stand at the riverbanks without the constant fear that used to grip their hearts during sudden downpours. Beyond bridging two sides of a river, this structure connects families to emergency care, steady livelihoods, and brighter opportunities—standing as a lasting symbol that their safety is protected and their community is never left behind.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-sur/barobo/1.png',
        alt: 'Barangay Tambis Barobo bridge photo 1',
        caption: 'Bridge at Barangay Tambis — Barobo, Surigao del Sur (Photo 1)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-sur/barobo/2.png',
        alt: 'Barangay Tambis Barobo bridge photo 2',
        caption: 'Bridge at Barangay Tambis — Barobo, Surigao del Sur (Photo 2)',
      },
    ],
  },
  {
    id: 'sds-poblacion-1',
    title: 'A Hall for the People, a Future for All: Municipal Hall Phase 1 in Barangay Poblacion, Lianga',
    province: 'Surigao del Sur',
    lgu: 'Barangay Poblacion, Municipality of Lianga, Surigao del Sur',
    program: 'FY 2024 LGSF - FALGU',
    dateLabel: 'LAMPUS 2.0 Field Documentation',
    summary:
      'Construction of Municipal Hall Phase 1 in Barangay Poblacion, Lianga providing a modern, spacious, and accessible home for local public service.',
    narrative:
      'For decades, the residents of Barangay Poblacion gathered in crowded, makeshift offices and rented spaces just to request basic public documents or seek essential local assistance. Everyday government interactions were hindered by inadequate space, long queues in heat, and fragmented services, making citizens feel detached from the very heart of their local governance. The completion of the Construction of Municipal Hall Phase 1 in Barangay Poblacion laid down a strong, modern foundation for local administration, creating a dignified, spacious, and welcoming home for public service. A vibrant sense of unity, trust, and pride now radiates throughout the community as residents walk into a home built entirely to serve them. Elders, families, and young citizens are welcomed into clean, comfortable halls where they are met with efficient care and warm smiles, transforming what used to be exhausting errands into moments of genuine connection. More than a structure of concrete and glass, Phase I of the Municipal Hall stands as a glowing symbol of progress and belonging, reassuring every constituent of the Municipality of Lianga that their needs are honored, their voices matter, and their community is moving forward together.',
    photos: [
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-sur/brgy-poblacion/1.png',
        alt: 'Barangay Poblacion Lianga municipal hall phase 1 photo 1',
        caption: 'Municipal Hall Phase 1 — Barangay Poblacion, Lianga (Photo 1)',
      },
      {
        src: 'https://htkglufoolcyypwfgetz.supabase.co/storage/v1/object/public/field-stories/surigao-del-sur/brgy-poblacion/2.png',
        alt: 'Barangay Poblacion Lianga municipal hall phase 1 photo 2',
        caption: 'Municipal Hall Phase 1 — Barangay Poblacion, Lianga (Photo 2)',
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
