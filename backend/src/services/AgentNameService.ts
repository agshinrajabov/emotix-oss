import { logger } from '../config/logger';

/**
 * AgentNameService
 *
 * Centralized agent naming utility with 80-name pool and workspace-level
 * deduplication. Used by both projects.ts (single-agent creation) and
 * AgentTeamGenerator.ts (batch team creation).
 *
 * @see specs/013-agent-quality-overhaul — Contract 2
 */
export class AgentNameService {
  /**
   * Pool of 80 diverse first names (40 female + 40 male).
   * Sourced from AgentTeamGenerator.ts original pool.
   */
  private static readonly NAME_POOL: string[] = [
    // Female
    'Sofia', 'Elena', 'Amara', 'Nadia', 'Lena', 'Maya', 'Clara', 'Zara',
    'Priya', 'Aisha', 'Luna', 'Ivy', 'Mila', 'Layla', 'Rosa', 'Hana',
    'Aria', 'Yuki', 'Chloe', 'Ines', 'Leila', 'Freya', 'Sana', 'Vera',
    'Dina', 'Elif', 'Kira', 'Nina', 'Tara', 'Noor', 'Jade', 'Esme',
    'Lina', 'Mei', 'Sara', 'Alya', 'Iris', 'Eva', 'Dana', 'Anya',
    // Male
    'Leo', 'Marco', 'Ethan', 'Omar', 'Nico', 'Kai', 'Ravi', 'Lucas',
    'Mateo', 'Idris', 'Felix', 'Hugo', 'Amir', 'Soren', 'Dante', 'Emil',
    'Theo', 'Arjun', 'Liam', 'Yusuf', 'Ivan', 'Axel', 'Joel', 'Tariq',
    'Finn', 'Samir', 'Leon', 'Kenzo', 'Noah', 'Aran', 'Emir', 'Dario',
    'Adam', 'Rami', 'Zain', 'Erik', 'Alan', 'Riku', 'Ozan', 'Vito',
  ];

  /**
   * Assign unique names for a batch of agents.
   *
   * @param count - Number of names needed
   * @param existingNames - Names already used in this workspace (first names extracted from DB)
   * @returns Array of unique first names (length === count)
   */
  static assignUniqueNames(count: number, existingNames: string[] = []): string[] {
    const usedSet = new Set(existingNames.map(n => n.toLowerCase()));
    const assigned: string[] = [];

    for (let i = 0; i < count; i++) {
      // Filter pool to exclude already-used names
      const available = AgentNameService.NAME_POOL.filter(
        n => !usedSet.has(n.toLowerCase())
      );

      // If all names exhausted, reset exclusion (very unlikely with 80-name pool)
      const pool = available.length > 0 ? available : AgentNameService.NAME_POOL;

      const picked = pool[Math.floor(Math.random() * pool.length)];
      usedSet.add(picked.toLowerCase());
      assigned.push(picked);
    }

    logger.info('🏷️ Agent names assigned', {
      count,
      existingCount: existingNames.length,
      assigned,
    });

    return assigned;
  }

  /**
   * Format agent display name from first name and role.
   *
   * @param firstName - The assigned first name (e.g., "Sofia")
   * @param role - Full role string (e.g., "Product Manager")
   * @returns Formatted name (e.g., "Sofia (PM)")
   */
  static formatAgentName(firstName: string, role: string): string {
    // Split on spaces, underscores, or hyphens to handle all role formats:
    // "Product Manager" → PM, "ux_researcher" → UR, "head_of_ux" → HOU
    const roleWords = role.trim().split(/[\s_-]+/).filter(Boolean);
    const shortRole = roleWords.length > 1
      ? roleWords.map(w => w[0].toUpperCase()).join('')
      : role.substring(0, 3).toUpperCase();

    return `${firstName} (${shortRole})`;
  }

  /**
   * Extract the first name from a formatted agent name like "Sofia (PM)".
   * Useful for collecting existing names from the database.
   *
   * @param formattedName - Agent name as stored in DB (e.g., "Sofia (PM)")
   * @returns First name only (e.g., "Sofia")
   */
  static extractFirstName(formattedName: string): string {
    const match = formattedName.match(/^([^(]+)/);
    return match ? match[1].trim() : formattedName.trim();
  }
}
