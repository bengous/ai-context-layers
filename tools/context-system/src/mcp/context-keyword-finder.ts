import { ContextFinder } from '../core/ContextFinder.js';
import { ContextReader } from '../core/ContextReader.js';
import type { ContextAIFile } from '../types.js';

export interface ContextMatch {
  path: string;
  domain: string;
  description: string;
  score: number;
  matches: {
    load_if?: string[];
    tags?: string[];
    domain?: boolean;
    description?: boolean;
  };
}

/**
 * Find context.ai files by keyword matching
 */
export class ContextKeywordFinder {
  private finder: ContextFinder;
  private reader: ContextReader;

  constructor() {
    this.finder = new ContextFinder();
    this.reader = new ContextReader();
  }

  /**
   * Find context.ai files matching keywords
   * @param keywords - Keywords to search for (e.g., ["auth", "login", "jwt"])
   * @returns Sorted list of matching contexts with relevance scores
   */
  async findByKeywords(keywords: string[]): Promise<ContextMatch[]> {
    // Get all context.ai files
    const allFiles = await this.finder.list();
    const matches: ContextMatch[] = [];

    // Check each file
    for (const filePath of allFiles) {
      const context = await this.reader.parseContext(filePath);
      if (!context) {
        continue;
      }

      const match = this.scoreContext(context, keywords, filePath);
      if (match.score > 0) {
        matches.push(match);
      }
    }

    // Sort by score (highest first)
    return matches.sort((a, b) => b.score - a.score);
  }

  /**
   * Score a context file against keywords
   */
  private scoreContext(context: ContextAIFile, keywords: string[], filePath: string): ContextMatch {
    let score = 0;
    const matchDetails: ContextMatch['matches'] = {};

    // Normalize keywords for matching
    const normalizedKeywords = keywords.map((k) => k.toLowerCase());

    // Check load_if patterns (highest weight)
    if (context.load_if) {
      const matchingPatterns: string[] = [];
      for (const pattern of context.load_if) {
        const normalizedPattern = pattern.toLowerCase();
        for (const keyword of normalizedKeywords) {
          if (normalizedPattern.includes(keyword)) {
            score += 10; // High weight for load_if matches
            matchingPatterns.push(pattern);
          }
        }
      }
      if (matchingPatterns.length > 0) {
        matchDetails.load_if = matchingPatterns;
      }
    }

    // Check domain (medium weight)
    if (context.domain) {
      const normalizedDomain = context.domain.toLowerCase();
      for (const keyword of normalizedKeywords) {
        if (normalizedDomain.includes(keyword)) {
          score += 5;
          matchDetails.domain = true;
          break;
        }
      }
    }

    // Check path (medium weight)
    const normalizedPath = filePath.toLowerCase();
    for (const keyword of normalizedKeywords) {
      if (normalizedPath.includes(keyword)) {
        score += 5;
      }
    }

    // Check description (low weight)
    if (context.description) {
      const normalizedDesc = context.description.toLowerCase();
      for (const keyword of normalizedKeywords) {
        if (normalizedDesc.includes(keyword)) {
          score += 2;
          matchDetails.description = true;
        }
      }
    }

    // Check tags if present (medium weight)
    if (context.metadata?.tags) {
      const matchingTags: string[] = [];
      for (const tag of context.metadata.tags) {
        const normalizedTag = tag.toLowerCase();
        for (const keyword of normalizedKeywords) {
          if (normalizedTag.includes(keyword)) {
            score += 3;
            matchingTags.push(tag);
          }
        }
      }
      if (matchingTags.length > 0) {
        matchDetails.tags = matchingTags;
      }
    }

    return {
      path: filePath,
      domain: context.domain,
      description: context.description,
      score,
      matches: matchDetails,
    };
  }

  /**
   * Find single best matching context
   */
  async findBestMatch(keywords: string[]): Promise<ContextMatch | null> {
    const matches = await this.findByKeywords(keywords);
    return matches.length > 0 ? matches[0] : null;
  }
}
