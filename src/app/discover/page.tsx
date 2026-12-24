'use client';
import { useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { Guard } from '@/components/layout/Guard';
import { Input } from '@/components/ui/Field';
import { Card } from '@/components/ui/Card';
import {
  MapPinIcon,
  HeartIcon,
  HomeIcon,
  SparkleIcon,
  ShieldIcon,
  SearchIcon,
} from '@/components/ui/icons';
import { maps } from '@/lib/dashboard';

const categories = [
  { title: 'Vet clinics', query: 'Veterinary clinics', icon: HeartIcon },
  { title: 'Emergency vets', query: '24 hour emergency vets', icon: ShieldIcon },
  { title: 'Dog parks', query: 'Dog friendly parks', icon: MapPinIcon },
  { title: 'Groomers', query: 'Pet grooming', icon: SparkleIcon },
  { title: 'Pet-friendly cafés', query: 'Dog friendly cafes and restaurants', icon: SearchIcon },
  { title: 'Daycare & boarding', query: 'Pet boarding and daycare', icon: HomeIcon },
];
export default function Discover() {
  const [area, setArea] = useState('');
  return (
    <Guard>
      <AppShell wide title="Discover">
        <div className="pet-passport rounded-3xl bg-harbor-800 p-6 text-white sm:p-9">
          <h2 className="text-3xl font-extrabold tracking-tight">Explore nearby</h2>
          <p className="mb-5 mt-2 text-sm">
            Choose a suburb or leave it blank to use your Google Maps location.
          </p>
          <label className="block max-w-md text-sm font-bold">
            Suburb or town
            <Input
              className="mt-2 bg-white"
              type="search"
              placeholder="e.g. Century City, Cape Town"
              maxLength={120}
              value={area}
              onChange={(e) => setArea(e.target.value)}
            />
          </label>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map(({ title, query, icon: Icon }) => (
            <a key={query} href={maps(query, area)} target="_blank" rel="noreferrer">
              <Card className="flex items-center gap-4 p-5 transition hover:-translate-y-1">
                <span className="rounded-2xl bg-harbor-100 p-3 text-harbor-800">
                  <Icon />
                </span>
                <span className="min-w-0 flex-1">
                  <strong>{title}</strong>
                  <span className="block text-sm opacity-70">Open in Google Maps</span>
                </span>
                ↗
              </Card>
            </a>
          ))}
        </div>
        <p className="mt-5 text-sm opacity-75">
          Call ahead to confirm opening hours, emergency availability and pet policies.
        </p>
      </AppShell>
    </Guard>
  );
}
