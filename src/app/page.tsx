import type { Metadata } from 'next';
import Landing from './Landing';

const title = 'Beacon · Everyday care and a community for lost pets';
const description =
  'A free digital home for your pet. Track care, save favourite moments and help neighbours look for missing pets in South Africa.';
const url = 'https://www.usebeacon.co.za/';
const image = {
  url: url + 'pet-care.webp',
  width: 1240,
  height: 1240,
  alt: 'A golden retriever and a tabby cat resting together',
};

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: url },
  openGraph: { type: 'website', siteName: 'Beacon', title, description, url, images: [image] },
  twitter: { card: 'summary_large_image', title, description, images: [image] },
};

export default Landing;
