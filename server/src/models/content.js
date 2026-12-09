import mongoose from 'mongoose';
import { softDelete } from './plugins/softDelete.js';
import { autoSlug } from './plugins/slug.js';

const { Schema, model } = mongoose;

const blogPostSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true },
    excerpt: String,
    body: String,
    coverImage: String,
    coverAlt: String,
    readMinutes: { type: Number, default: 1 },
    tags: [String],
    author: { type: Schema.Types.ObjectId, ref: 'User' },
    published: { type: Boolean, default: false, index: true },
    publishedAt: Date,
  },
  { timestamps: true }
);
blogPostSchema.pre('save', function (next) {
  if (this.isModified('body')) this.readMinutes = Math.max(1, Math.round(String(this.body || '').split(/\s+/).length / 220));
  if (this.published && !this.publishedAt) this.publishedAt = new Date();
  next();
});
blogPostSchema.index({ published: 1, publishedAt: -1 });
blogPostSchema.plugin(autoSlug, { source: 'title' });
blogPostSchema.plugin(softDelete);
export const BlogPost = model('BlogPost', blogPostSchema);

const testimonialSchema = new Schema(
  {
    name: { type: String, required: true },
    context: String, // e.g. "Wedding party, Kaduna"
    quote: { type: String, required: true },
    photoUrl: String,
    rating: { type: Number, min: 1, max: 5, default: 5 },
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
  },
  { timestamps: true }
);
export const Testimonial = model('Testimonial', testimonialSchema);

const faqSchema = new Schema(
  {
    question: { type: String, required: true },
    answer: { type: String, required: true },
    topic: { type: String, default: 'general', index: true },
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
  },
  { timestamps: true }
);
export const FAQ = model('FAQ', faqSchema);

const settingSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    value: Schema.Types.Mixed,
    description: String,
  },
  { timestamps: true }
);
export const Setting = model('Setting', settingSchema);

const newsletterSubscriberSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    source: String,
    unsubscribedAt: Date,
  },
  { timestamps: true }
);
/** Messages from the contact page. */
const contactMessageSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, lowercase: true },
    phone: String,
    topic: { type: String, default: 'other' },
    message: { type: String, required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User' },
    status: { type: String, enum: ['new', 'replied', 'archived'], default: 'new', index: true },
    handledBy: { type: Schema.Types.ObjectId, ref: 'User' },
    handledAt: Date,
    ip: String,
  },
  { timestamps: true }
);
contactMessageSchema.index({ createdAt: -1 });
export const ContactMessage = model('ContactMessage', contactMessageSchema);

export const NewsletterSubscriber = model('NewsletterSubscriber', newsletterSubscriberSchema);
