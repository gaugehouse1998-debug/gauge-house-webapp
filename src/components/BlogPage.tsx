import React from 'react';
import { ArrowRight, BookOpen, CalendarDays, ChevronRight, Clock3 } from 'lucide-react';
import { BLOG_POSTS, BlogPost } from '../data/blogData';
import { SEOHead } from './SEOHead';
import { SEOLink } from './SEOLink';
import { AdsterraBanner } from './AdsterraBanner';
import { BASE_URL, generateBreadcrumbSchema } from '../utils/seo';

interface BlogPageProps {
  navigate: (route: string) => void;
  post?: BlogPost;
}

const formatPublishedDate = (value: string) =>
  new Intl.DateTimeFormat('en-PK', { dateStyle: 'long' }).format(new Date(`${value}T00:00:00`));

export const BlogPage: React.FC<BlogPageProps> = ({ navigate, post }) => {
  if (!post) {
    const breadcrumbSchema = generateBreadcrumbSchema([
      { name: 'Home', url: '/' },
      { name: 'Industry Blog', url: '/blog' },
    ]);
    const blogSchema = {
      '@context': 'https://schema.org',
      '@type': 'Blog',
      name: 'Gauge House Industrial Measurement & Safety Blog',
      description: 'Practical industrial measurement guidance and researched workplace-safety lessons for engineers, maintenance teams and factory leaders in Pakistan.',
      url: `${BASE_URL}/blog`,
      publisher: { '@type': 'Organization', name: 'Gauge House', url: `${BASE_URL}/` },
    };

    return (
      <div className="min-h-screen bg-neutral-50 py-8 sm:py-10">
        <SEOHead
          title="Industrial Measurement & Safety Blog | Gauge House Pakistan"
          description="Read Gauge House articles on industrial measurement, Pakistan factory safety lessons, pressure systems, fire readiness, structural risk and worker heat exposure."
          canonicalPath="/blog"
          jsonLd={[breadcrumbSchema, blogSchema]}
        />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <AdsterraBanner className="mb-6" />
          <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-xs text-neutral-500">
            <SEOLink to="/" navigate={navigate} className="transition-colors hover:text-orange-600">Home</SEOLink>
            <ChevronRight className="h-3.5 w-3.5" />
            <span className="font-semibold text-neutral-900">Industry Blog</span>
          </nav>

          <section className="mb-10 overflow-hidden rounded-3xl bg-neutral-950 px-6 py-10 text-white sm:px-10 sm:py-14">
            <div className="max-w-3xl">
              <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-orange-300">
                <BookOpen className="h-4 w-4" /> Gauge House Knowledge
              </span>
              <h1 className="mb-4 text-3xl font-black tracking-tight sm:text-4xl lg:text-5xl">
                Industrial Measurement & Safety Insights
              </h1>
              <p className="max-w-2xl text-sm leading-7 text-neutral-300 sm:text-base">
                Research-led articles for engineers, maintenance teams, factory owners and procurement professionals. Explore instrument selection, pressure-system guidance and lessons from Pakistan’s industrial safety record.
              </p>
            </div>
          </section>

          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-orange-600">Latest articles</p>
              <h2 className="mt-1 text-2xl font-extrabold text-neutral-900">Knowledge for better instrument decisions</h2>
            </div>
            <span className="text-xs text-neutral-500">{BLOG_POSTS.length} articles</span>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {BLOG_POSTS.map((item) => (
              <article key={item.slug} className="group flex h-full flex-col rounded-2xl border border-neutral-200 bg-white p-6 shadow-xs transition-all hover:-translate-y-1 hover:border-orange-300 hover:shadow-md">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-md bg-orange-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-orange-700">{item.category}</span>
                  <span className="flex items-center gap-1 text-xs text-neutral-400"><Clock3 className="h-3.5 w-3.5" />{item.readTime}</span>
                </div>
                <h2 className="mb-3 text-lg font-extrabold leading-snug text-neutral-900 transition-colors group-hover:text-orange-600">
                  <SEOLink to={`/blog/${item.slug}`} navigate={navigate}>{item.title}</SEOLink>
                </h2>
                <p className="mb-6 flex-1 text-sm leading-6 text-neutral-600">{item.summary}</p>
                <div className="flex items-center justify-between border-t border-neutral-100 pt-4">
                  <span className="text-xs text-neutral-400">{formatPublishedDate(item.publishedDate)}</span>
                  <SEOLink to={`/blog/${item.slug}`} navigate={navigate} className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-600 transition-colors hover:text-orange-700">
                    Read article <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </SEOLink>
                </div>
              </article>
            ))}
          </div>

          <section className="mt-12 rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8">
            <h2 className="text-xl font-extrabold text-neutral-900">Looking for a particular instrument?</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-600">Browse the Gauge House catalogue or review our technical guides for more detailed engineering topics.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <SEOLink to="/catalog" navigate={navigate} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-xs font-bold text-white transition-colors hover:bg-orange-700">Browse catalogue <ArrowRight className="h-4 w-4" /></SEOLink>
              <SEOLink to="/guides" navigate={navigate} className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 px-5 py-3 text-xs font-bold text-neutral-800 transition-colors hover:border-orange-400 hover:text-orange-700">Technical guides</SEOLink>
            </div>
          </section>
        </div>
      </div>
    );
  }

  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: 'Home', url: '/' },
    { name: 'Industry Blog', url: '/blog' },
    { name: post.h1, url: `/blog/${post.slug}` },
  ]);
  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.metaDescription,
    datePublished: post.publishedDate,
    dateModified: post.publishedDate,
    author: { '@type': 'Organization', name: 'Gauge House Editorial Team', url: `${BASE_URL}/` },
    publisher: { '@type': 'Organization', name: 'Gauge House', url: `${BASE_URL}/` },
    mainEntityOfPage: { '@type': 'WebPage', '@id': `${BASE_URL}/blog/${post.slug}` },
  };

  return (
    <div className="min-h-screen bg-neutral-50 py-8 sm:py-10">
      <SEOHead
        title={`${post.title} | Gauge House Pakistan`}
        description={post.metaDescription}
        canonicalPath={`/blog/${post.slug}`}
        type="article"
        jsonLd={[breadcrumbSchema, articleSchema]}
      />
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <AdsterraBanner className="mb-6" />
        <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-xs text-neutral-500">
          <SEOLink to="/" navigate={navigate} className="transition-colors hover:text-orange-600">Home</SEOLink>
          <ChevronRight className="h-3.5 w-3.5" />
          <SEOLink to="/blog" navigate={navigate} className="transition-colors hover:text-orange-600">Industry Blog</SEOLink>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="max-w-xs truncate font-semibold text-neutral-900">{post.h1}</span>
        </nav>

        <article className="mb-8 overflow-hidden rounded-2xl border border-neutral-200 bg-white p-6 shadow-xs sm:p-10">
          <div className="mb-5 flex flex-wrap items-center gap-3 border-b border-neutral-100 pb-5 text-xs text-neutral-500">
            <span className="rounded-md bg-orange-100 px-2.5 py-1 font-bold uppercase tracking-wide text-orange-700">{post.category}</span>
            <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" />{formatPublishedDate(post.publishedDate)}</span>
            <span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5" />{post.readTime}</span>
          </div>
          <h1 className="mb-5 text-3xl font-black leading-tight tracking-tight text-neutral-950 sm:text-4xl">{post.h1}</h1>
          <p className="mb-8 rounded-xl border-l-4 border-orange-500 bg-orange-50 px-5 py-4 text-sm leading-7 text-neutral-700">{post.summary}</p>

          <div className="space-y-8">
            {post.sections.map((section) => (
              <section key={section.heading}>
                <h2 className="mb-3 text-xl font-extrabold leading-snug text-neutral-900">{section.heading}</h2>
                {section.paragraphs.map((paragraph, index) => (
                  <p key={index} className="mb-3 text-sm leading-7 text-neutral-700 sm:text-base">{paragraph}</p>
                ))}
                {section.keyPoints && (
                  <ul className="mt-4 space-y-2 rounded-xl bg-neutral-50 p-5 text-sm leading-6 text-neutral-700">
                    {section.keyPoints.map((point) => <li key={point} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-orange-600" /><span>{point}</span></li>)}
                  </ul>
                )}
              </section>
            ))}
          </div>

          {post.sources && post.sources.length > 0 && (
            <section className="mt-9 border-t border-neutral-200 pt-6">
              <h2 className="mb-3 text-base font-extrabold text-neutral-900">Sources & further reading</h2>
              <ul className="space-y-2 text-sm leading-6 text-neutral-600">
                {post.sources.map((source) => (
                  <li key={source.url}>
                    <a href={source.url} target="_blank" rel="noopener noreferrer" className="font-medium text-orange-700 underline decoration-orange-300 underline-offset-2 hover:text-orange-800">
                      {source.label}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="mt-9 rounded-xl border border-orange-200 bg-orange-50/70 p-5">
            <h2 className="mb-2 text-base font-extrabold text-neutral-900">Key takeaway</h2>
            <p className="text-sm leading-7 text-neutral-700">{post.keyTakeaway}</p>
          </div>
          <div className="mt-8 flex flex-wrap gap-3">
            <SEOLink to="/catalog" navigate={navigate} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-xs font-bold text-white transition-colors hover:bg-orange-700">Explore instruments <ArrowRight className="h-4 w-4" /></SEOLink>
            <SEOLink to="/blog" navigate={navigate} className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 px-5 py-3 text-xs font-bold text-neutral-800 transition-colors hover:border-orange-400 hover:text-orange-700">All blog articles</SEOLink>
          </div>
        </article>

        <section className="rounded-2xl bg-neutral-950 p-6 text-white sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-orange-400">Gauge House · Est. 1998</p>
          <h2 className="mt-2 text-xl font-extrabold">Need help specifying an industrial instrument?</h2>
          <p className="mt-2 text-sm leading-6 text-neutral-300">Share your required range, dial size, process connection, wetted material and quantity with our team.</p>
          <a href="https://wa.me/923354499186" target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-xs font-bold text-white transition-colors hover:bg-orange-700">Discuss your requirement <ArrowRight className="h-4 w-4" /></a>
        </section>

        <div className="mt-8 text-center text-xs text-neutral-500">
          <SEOLink to="/guides" navigate={navigate} className="font-semibold text-orange-600 hover:text-orange-700">Explore the technical knowledge base <ArrowRight className="inline h-3.5 w-3.5" /></SEOLink>
        </div>
      </div>
    </div>
  );
};
