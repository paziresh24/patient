import type { LucideIcon } from 'lucide-react';
import {
  Accessibility,
  Activity,
  Apple,
  Baby,
  BedDouble,
  Biohazard,
  Bone,
  Brain,
  Bug,
  Dna,
  Droplet,
  Droplets,
  Ear,
  Eye,
  Flower,
  Flower2,
  Hand,
  HandHeart,
  Heart,
  HeartPulse,
  Leaf,
  MessageCircleHeart,
  Microscope,
  Pill,
  Ribbon,
  ScanLine,
  Scissors,
  Siren,
  Smile,
  Sparkles,
  Stethoscope,
  User,
  Utensils,
  Wind,
  Zap,
} from 'lucide-react';

/**
 * One outline glyph per specialty for the top chip (same lucide family and weight as the other filter icons, so the chosen specialty
 * does not turn into a coloured picture). The specialty list itself keeps the curated pictures.
 */
const SPECIALTY_GLYPH: Record<string, LucideIcon> = {
  orthopedics: Bone,
  'obstetrics-gynecology': Flower2,
  ophthalmology: Eye,
  gastroenterology: Utensils,
  urology: Droplet,
  endocrinology: Activity,
  cardiovascular: HeartPulse,
  internal: Stethoscope,
  'dental-oral': Smile,
  dermatology: Hand,
  surgery: Scissors,
  pediatrics: Baby,
  psychiatry: Brain,
  pulmonology: Wind,
  otorhinolaryngology: Ear,
  'anesthesia-and-intensive-care': BedDouble,
  oncology: Ribbon,
  'laboratory-and-imaging': Microscope,
  'general-practitioner': User,
  nutrition: Apple,
  psychology: MessageCircleHeart,
  genetics: Dna,
  'emergency-medicine': Siren,
  'palliative-care': HandHeart,
  infectious: Bug,
  neurology: Zap,
  'traditional-medicine': Leaf,
  rehabilitation: Accessibility,
  'corona-virus': Biohazard,
  pharmacology: Pill,
  'sexual-health': Heart,
  beauty: Sparkles,
  allergies: Flower,
  diabetes: Droplets,
  imaging: ScanLine,
};

/** `/s/<city>/<specialty>/…` → that specialty's outline glyph (undefined for anything else → the standard «تخصص» glyph). */
export const getSpecialtyGlyph = (url?: string): LucideIcon | undefined => {
  const parts = url?.split(/[?#]/)[0].split('/').filter(Boolean);
  const slug = parts?.[2];
  return parts?.[0] === 's' && slug ? SPECIALTY_GLYPH[slug] : undefined;
};
