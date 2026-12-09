"""Development seed command for Learnova.

Enforces execution ONLY in development/test environments.
Initializes canonical roles, the 3 one-click demo accounts (including teacher
Mam Faryal), the 7 badges and 3 challenges, 10 full published CS/Engineering
courses (3 topics & 6 lessons each), 100 approved questions, 30 published
assessments/assignments, and downloadable media files.
"""

import hashlib
import logging
import os
import sys
import uuid
from decimal import Decimal
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import SessionLocal
from app.models.assessment import Assessment, AssessmentQuestion
from app.models.course import Course
from app.models.course_teacher import CourseTeacher
from app.models.gamification import Badge, Challenge, GamificationProfile
from app.models.lesson import Lesson
from app.models.profile import UserProfile
from app.models.question import Question
from app.models.resource import LearningResource
from app.models.role import Role
from app.models.topic import Topic
from app.models.topic_prerequisite import TopicPrerequisite
from app.models.user import User
from app.services.media_service import MEDIA_URI_PREFIX, MediaService

logger = logging.getLogger("learnova.cli.seed")

SEED_NAMESPACE = uuid.UUID("a0d5c8e2-4f91-4b7d-9e32-1c8b7f0a6d45")


def _det_id(key: str) -> uuid.UUID:
    """Return a deterministic UUIDv5 scoped to the Learnova seed namespace."""
    return uuid.uuid5(SEED_NAMESPACE, key)


def _mcq(
    topic_idx: int,
    difficulty: str,
    points: int,
    prompt: str,
    opts: List[Tuple[str, str]],
    correct_id: str,
    explanation: str,
) -> Dict[str, Any]:
    return {
        "topic_idx": topic_idx,
        "type": "multiple_choice",
        "difficulty": difficulty,
        "points": points,
        "prompt": prompt,
        "explanation": explanation,
        "payload": {
            "options": [{"id": oid, "text": txt} for oid, txt in opts],
            "is_multiple_correct_allowed": False,
        },
        "answer_key": {"correct_option_ids": [correct_id]},
    }


def _tf(
    topic_idx: int,
    difficulty: str,
    points: int,
    prompt: str,
    correct_bool: bool,
    explanation: str,
) -> Dict[str, Any]:
    return {
        "topic_idx": topic_idx,
        "type": "true_false",
        "difficulty": difficulty,
        "points": points,
        "prompt": prompt,
        "explanation": explanation,
        "payload": {},
        "answer_key": {"correct_bool": correct_bool},
    }


def _pdf_escape(text: str) -> str:
    safe = "".join(ch if 32 <= ord(ch) <= 126 else " " for ch in text)
    return safe.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _build_minimal_pdf(title: str, lines: List[str]) -> bytes:
    """Build a spec-compliant single-page PDF 1.4 document with valid xref offsets."""
    stream_lines = [
        "BT",
        "/F1 15 Tf",
        "54 748 Td",
        f"({_pdf_escape(title)}) Tj",
        "/F1 10 Tf",
        "0 -24 Td",
    ]
    for line in lines:
        stream_lines.append(f"({_pdf_escape(line)}) Tj")
        stream_lines.append("0 -16 Td")
    stream_lines.append("ET")
    stream_bytes = "\n".join(stream_lines).encode("latin-1", errors="replace")

    objects = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        (
            b"3 0 obj\n"
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            b"/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\n"
            b"endobj\n"
        ),
        b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
        (
            f"5 0 obj\n<< /Length {len(stream_bytes)} >>\nstream\n".encode("ascii")
            + stream_bytes
            + b"\nendstream\nendobj\n"
        ),
    ]

    buf = bytearray(b"%PDF-1.4\n")
    offsets: List[int] = [0]
    for obj in objects:
        offsets.append(len(buf))
        buf.extend(obj)

    xref_pos = len(buf)
    buf.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    buf.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        buf.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    buf.extend(
        (
            f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\n"
            f"startxref\n{xref_pos}\n%%EOF\n"
        ).encode("ascii")
    )
    return bytes(buf)


CANONICAL_ROLES = [
    {
        "id": uuid.UUID("11111111-1111-1111-1111-111111111111"),
        "name": "student",
        "description": "Student learner account with course and assessment access",
    },
    {
        "id": uuid.UUID("22222222-2222-2222-2222-222222222222"),
        "name": "teacher",
        "description": "Teacher account with course management and curriculum authoring access",
    },
    {
        "id": uuid.UUID("33333333-3333-3333-3333-333333333333"),
        "name": "administrator",
        "description": "System administrator with platform governance and oversight privileges",
    },
]

CANONICAL_BADGES = [
    {
        "id": "badge-first-step",
        "title": "First Step",
        "description": "Enrolled in a course and completed the first curriculum unit.",
        "icon": "Footprints",
        "category": "achievement",
        "criteria_type": "lesson_count",
        "criteria_threshold": Decimal("1.00"),
    },
    {
        "id": "badge-diagnostic",
        "title": "Diagnostic Pioneer",
        "description": "Completed initial diagnostic baseline assessment to calibrate mastery.",
        "icon": "Compass",
        "category": "achievement",
        "criteria_type": "diagnostic_count",
        "criteria_threshold": Decimal("1.00"),
    },
    {
        "id": "badge-syntax-master",
        "title": "Syntax Virtuoso",
        "description": "Achieved 85%+ mastery in a core curriculum topic.",
        "icon": "Code",
        "category": "mastery",
        "criteria_type": "mastery_score",
        "criteria_threshold": Decimal("0.85"),
    },
    {
        "id": "badge-streak",
        "title": "Streak Sentinel",
        "description": "Maintained a 3-day or greater continuous learning streak.",
        "icon": "Flame",
        "category": "streak",
        "criteria_type": "streak_days",
        "criteria_threshold": Decimal("3.00"),
    },
    {
        "id": "badge-adaptive-ace",
        "title": "Adaptive Ace",
        "description": "Complete an adaptive practice session with score above 80%.",
        "icon": "Zap",
        "category": "mastery",
        "criteria_type": "practice_score",
        "criteria_threshold": Decimal("80.00"),
    },
    {
        "id": "badge-exam-scholar",
        "title": "Summative Scholar",
        "description": "Successfully pass a formal final examination and satisfy course completion criteria.",
        "icon": "GraduationCap",
        "category": "exam",
        "criteria_type": "final_exam_passed",
        "criteria_threshold": Decimal("1.00"),
    },
    {
        "id": "badge-mastery-titan",
        "title": "Mastery Titan",
        "description": "Attain 100% topic mastery across all course syllabus units.",
        "icon": "Crown",
        "category": "mastery",
        "criteria_type": "all_topics_mastered",
        "criteria_threshold": Decimal("1.00"),
    },
]

CANONICAL_CHALLENGES = [
    {
        "id": "challenge-weekly-streak",
        "title": "Streak Master",
        "description": "Maintain a 3-day continuous learning streak this week.",
        "xp_reward": 150,
        "challenge_type": "streak_target",
        "target_value": 3,
        "is_active": True,
    },
    {
        "id": "challenge-practice-ace",
        "title": "Practice Virtuoso",
        "description": "Complete 2 adaptive practice sessions.",
        "xp_reward": 200,
        "challenge_type": "practice_count",
        "target_value": 2,
        "is_active": True,
    },
    {
        "id": "challenge-curriculum-explorer",
        "title": "Curriculum Explorer",
        "description": "Complete 3 course lessons.",
        "xp_reward": 150,
        "challenge_type": "lesson_count",
        "target_value": 3,
        "is_active": True,
    },
]

_COURSE_SPECS: List[Dict[str, Any]] = [
    {
        "slug": "dsa",
        "title": "Data Structures & Algorithms",
        "short": "DSA",
        "description": "Rigorous study of linear structures, hierarchical trees, balanced search indexes, and graph traversal & shortest-path algorithms with asymptotic analysis.",
        "topics": [
            ("Asymptotic Complexity & Linear Structures", "Big-O notation, arrays, linked lists, stacks, and queues.", ["Big-O, Theta & Omega Bounds", "Linked Lists, Stacks & Queues"]),
            ("Trees, Heaps & Hash Tables", "Binary search trees, AVL rotations, heaps, and hash collision resolution.", ["Binary Search Trees & Traversals", "Priority Queues & Hash Maps"]),
            ("Graphs & Dynamic Programming", "BFS/DFS, Dijkstra, topological sort, and memoized recurrence relations.", ["BFS, DFS & Shortest Paths", "Dynamic Programming & Memoization"]),
        ],
        "questions": [
            _mcq(0, "easy", 1, "What is the worst-case time complexity of binary search on a sorted array of n elements?", [("a", "O(1)"), ("b", "O(log n)"), ("c", "O(n)"), ("d", "O(n log n)")], "b", "Each comparison halves the remaining search interval."),
            _mcq(0, "easy", 1, "Which linear data structure strictly follows Last-In, First-Out (LIFO) semantics?", [("a", "Queue"), ("b", "Stack"), ("c", "Min-Heap"), ("d", "Hash Table")], "b", "A stack pushes and pops elements from the same top end."),
            _tf(0, "easy", 1, "Inserting at the head of a singly linked list with a head pointer takes O(1) time.", True, "Updating the new node's next reference and the head pointer requires constant work."),
            _mcq(0, "medium", 2, "Which operation on a standard dynamic array has O(n) worst-case time despite O(1) amortized cost?", [("a", "Index lookup"), ("b", "Reading the last element"), ("c", "Append triggering buffer resize"), ("d", "Updating an index value")], "c", "Resizing allocates a larger array and copies all n existing elements."),
            _mcq(1, "easy", 1, "An in-order traversal of a valid Binary Search Tree visits keys in which order?", [("a", "Level order"), ("b", "Sorted ascending order"), ("c", "Post-fix reverse order"), ("d", "Random bucket order")], "b", "Left subtree < root < right subtree guarantees sorted output on in-order traversal."),
            _tf(1, "medium", 2, "Removing the minimum element from a binary min-heap runs in O(log n) worst-case time.", True, "Replacing the root and sifting down traverses at most the height of the complete binary tree."),
            _mcq(1, "hard", 3, "Under simple uniform hashing with load factor alpha = n/m, what is the expected unsuccessful lookup cost in chaining?", [("a", "O(1)"), ("b", "Theta(1 + alpha)"), ("c", "Theta(log n)"), ("d", "Theta(alpha^2)")], "b", "Each bucket holds alpha keys on average plus O(1) to hash the key."),
            _mcq(2, "medium", 2, "Which algorithm computes shortest paths from a single source in graphs with non-negative edge weights?", [("a", "Prim's MST"), ("b", "Dijkstra's algorithm"), ("c", "Kruskal's algorithm"), ("d", "Floyd-Warshall")], "b", "Dijkstra greedily relaxes outgoing edges in non-decreasing distance order."),
            _tf(2, "hard", 3, "Every Directed Acyclic Graph (DAG) admits at least one valid topological ordering.", True, "A finite DAG always contains at least one vertex with zero in-degree."),
            _mcq(2, "hard", 3, "Which pair of properties characterizes problems solvable effectively by dynamic programming?", [("a", "Greedy choice and randomness"), ("b", "Optimal substructure and overlapping subproblems"), ("c", "Zero cycles and unit weights"), ("d", "Divide-only independence")], "b", "DP caches solutions to recurring subproblems that build optimal global answers."),
        ],
    },
    {
        "slug": "os",
        "title": "Operating Systems & Concurrency",
        "short": "OS",
        "description": "Deep dive into kernel abstractions, CPU scheduling, mutexes and deadlocks, paging/virtual memory, and file system persistence.",
        "topics": [
            ("Processes, Threads & CPU Scheduling", "Context switching, PCB lifecycle, preemptive schedulers, and multi-core dispatching.", ["Process Lifecycle & Context Switching", "Preemptive CPU Scheduling Policies"]),
            ("Synchronization, Locks & Deadlocks", "Critical sections, semaphores, condition variables, and Coffman deadlock conditions.", ["Mutexes, Semaphores & Monitors", "Deadlock Prevention & Banker's Algorithm"]),
            ("Virtual Memory & File Systems", "Multi-level page tables, TLB hits, page replacement, and inode storage.", ["Paging, TLB & Page Replacement", "Inodes, Journaling & Disk I/O"]),
        ],
        "questions": [
            _mcq(0, "easy", 1, "Which kernel structure holds a process's saved CPU registers, state, and open file descriptors?", [("a", "Inode"), ("b", "Process Control Block (PCB)"), ("c", "Page Frame Table"), ("d", "TLB Entry")], "b", "The PCB encapsulates all execution context required for context switches."),
            _tf(0, "easy", 1, "Threads belonging to the same process share virtual address space and heap memory.", True, "Each thread keeps its own stack and registers while sharing code, data, and heap."),
            _mcq(0, "medium", 2, "Which scheduling policy can suffer from the convoy effect when a long CPU-bound job runs first?", [("a", "Round Robin"), ("b", "First-Come, First-Served (FCFS)"), ("c", "Shortest Remaining Time First"), ("d", "Multilevel Feedback Queue")], "b", "Short jobs wait behind one long non-preemptive CPU burst under FCFS."),
            _mcq(0, "medium", 2, "In Round Robin scheduling, decreasing the time quantum toward zero mainly increases what overhead?", [("a", "External fragmentation"), ("b", "Context-switch frequency"), ("c", "Page fault rate"), ("d", "Disk seek latency")], "b", "More frequent timer interrupts trigger extra kernel context switches."),
            _mcq(1, "easy", 1, "Which four Coffman conditions must all hold simultaneously for a resource deadlock to occur?", [("a", "Starvation, priority, paging, locking"), ("b", "Mutual exclusion, hold-and-wait, no preemption, circular wait"), ("c", "Racing, preemption, caching, buffering"), ("d", "Paging, swapping, thrashing, locking")], "b", "Breaking any one of the four Coffman conditions prevents deadlock."),
            _tf(1, "medium", 2, "A binary semaphore and a mutex with ownership differ because only the owning thread should unlock a mutex.", True, "Mutex ownership enables priority inheritance and strict unlock safety checks."),
            _mcq(1, "hard", 3, "Acquiring locks in a fixed global ascending order prevents deadlock by breaking which Coffman condition?", [("a", "Mutual exclusion"), ("b", "Circular wait"), ("c", "Hold and wait"), ("d", "No preemption")], "b", "Total lock ordering makes a wait-for cycle mathematically impossible."),
            _mcq(2, "easy", 1, "Which hardware cache accelerates virtual-to-physical page number translation?", [("a", "Translation Lookaside Buffer (TLB)"), ("b", "ALU Pipeline"), ("c", "DMA Controller"), ("d", "Interrupt Vector Table")], "a", "The TLB caches recent page table translations inside the MMU."),
            _tf(2, "hard", 3, "Belady's anomaly demonstrates that increasing allocated frames can sometimes raise page faults under FIFO replacement.", True, "Unlike LRU, FIFO lacks the stack inclusion property."),
            _mcq(2, "hard", 3, "Severe thrashing occurs in virtual memory systems primarily when:", [("a", "The TLB size doubles"), ("b", "Combined active working sets exceed available physical RAM"), ("c", "DMA transfers bypass the cache"), ("d", "Disk blocks are contiguous")], "b", "Processes repeatedly evict each other's working-set pages and spend time paging instead of executing."),
        ],
    },
    {
        "slug": "dbms",
        "title": "Database Management Systems",
        "short": "DBMS",
        "description": "Relational modeling, ER-to-schema mapping, SQL query optimization, normal forms (1NF-BCNF), and ACID transaction recovery with MVCC.",
        "topics": [
            ("ER Modeling & Relational Algebra", "Entities, cardinalities, foreign keys, and projection/selection/join operators.", ["EERD Modeling & Relational Mapping", "Relational Algebra & SQL Joins"]),
            ("Normalization & Indexing", "Functional dependencies, 3NF/BCNF decomposition, and B+ tree indexes.", ["Functional Dependencies & BCNF", "B+ Trees & Query Cost Plans"]),
            ("Transactions, Concurrency & Recovery", "ACID properties, 2PL, isolation levels, and write-ahead logging (WAL).", ["ACID, Two-Phase Locking & MVCC", "Write-Ahead Logging & Crash Recovery"]),
        ],
        "questions": [
            _mcq(0, "easy", 1, "Which constraint guarantees every non-null foreign key matches an existing primary key in the referenced table?", [("a", "Domain constraint"), ("b", "Referential integrity"), ("c", "Check constraint"), ("d", "View isolation")], "b", "Referential integrity prevents orphaned child records."),
            _tf(0, "easy", 1, "In relational algebra, the selection operator (sigma) filters rows while projection (pi) selects columns.", True, "Sigma applies row predicates and pi picks specific attributes."),
            _mcq(0, "medium", 2, "Which SQL join retains all rows from the left table and fills unmatched right columns with NULL?", [("a", "INNER JOIN"), ("b", "LEFT OUTER JOIN"), ("c", "CROSS JOIN"), ("d", "NATURAL INTERSECT")], "b", "LEFT OUTER JOIN preserves unmatched rows from the left relation."),
            _mcq(0, "medium", 2, "A weak entity set in an EER diagram requires what to uniquely identify its instances?", [("a", "Only a surrogate auto-increment key"), ("b", "A partial key combined with its identifying owner entity's key"), ("c", "A recursive self-join"), ("d", "Denormalized JSON attributes")], "b", "Weak entities depend on an identifying relationship for full key uniqueness."),
            _mcq(1, "easy", 1, "What data structure underlies standard range-query database indexes in PostgreSQL and InnoDB?", [("a", "Unordered linked list"), ("b", "B+ Tree"), ("c", "Fixed stack"), ("d", "Adjacency matrix")], "b", "Balanced B+ trees support logarithmic lookups and linked-leaf range scans."),
            _mcq(1, "hard", 3, "A relation is in Boyce-Codd Normal Form (BCNF) if for every non-trivial functional dependency X -> Y:", [("a", "Y is a numeric attribute"), ("b", "X is a superkey of the relation"), ("c", "X has only one column"), ("d", "The table has fewer than five columns")], "b", "BCNF eliminates all anomalies caused by non-superkey determinants."),
            _tf(1, "medium", 2, "Lossless-join decomposition ensures joining decomposed tables back together recovers the exact original rows without spurious tuples.", True, "Preserving a shared superkey on one side guarantees lossless reconstruction."),
            _mcq(2, "easy", 1, "Which ACID property ensures committed changes survive power loss or system crashes?", [("a", "Atomicity"), ("b", "Durability"), ("c", "Isolation"), ("d", "Elasticity")], "b", "Durability persists committed transactions to non-volatile storage."),
            _mcq(2, "hard", 3, "Under Write-Ahead Logging (WAL), what must reach stable storage before a modified data page is flushed to disk?", [("a", "All secondary indexes"), ("b", "The corresponding undo/redo log records"), ("c", "A full database backup"), ("d", "Client confirmation ACK")], "b", "WAL guarantees crash recovery can undo uncommitted edits or redo committed ones."),
            _tf(2, "hard", 3, "Strict Two-Phase Locking avoids cascading aborts by holding exclusive write locks until commit or rollback.", True, "Other transactions cannot read dirty uncommitted values while X-locks are held."),
        ],
    },
    {
        "slug": "networks",
        "title": "Computer Networks & Protocols",
        "short": "Networks",
        "description": "Layered internet architecture from Ethernet frames and IP subnetting to reliable TCP congestion control, TLS, DNS, and HTTP/2.",
        "topics": [
            ("Link & Network Layers (IP & Routing)", "MAC framing, CIDR subnetting, ARP, OSPF link-state, and BGP inter-domain routing.", ["Subnetting, CIDR & ARP Resolution", "OSPF & BGP Routing Protocols"]),
            ("Transport Layer (TCP & UDP)", "Three-way handshake, sliding windows, AIMD congestion control, and UDP datagrams.", ["UDP vs TCP State Machine", "Flow & Congestion Control (AIMD)"]),
            ("Application Protocols & Network Security", "DNS hierarchy, HTTP persistence, TLS handshakes, and NAT traversal.", ["DNS Resolution & HTTP/2", "TLS Handshake & NAT Mechanics"]),
        ],
        "questions": [
            _mcq(0, "easy", 1, "How many usable host IPv4 addresses are available inside a /26 CIDR subnet?", [("a", "30"), ("b", "62"), ("c", "64"), ("d", "126")], "b", "A /26 mask leaves 6 host bits: 2^6 - 2 = 62 usable host addresses."),
            _mcq(0, "easy", 1, "Which protocol resolves an IPv4 address on a local LAN segment into its corresponding MAC address?", [("a", "DNS"), ("b", "ARP"), ("c", "ICMP"), ("d", "DHCP")], "b", "Address Resolution Protocol maps local Layer-3 IPs to Layer-2 Ethernet MACs."),
            _tf(0, "medium", 2, "OSPF is an intra-domain link-state routing protocol that computes shortest paths using Dijkstra's algorithm.", True, "Routers flood link-state advertisements within an area to build identical topology maps."),
            _mcq(0, "hard", 3, "Which field in an IPv4 header prevents packets from looping indefinitely across misconfigured routers?", [("a", "Fragment Offset"), ("b", "Time To Live (TTL)"), ("c", "Window Size"), ("d", "Sequence Number")], "b", "Each hop decrements TTL and drops the packet with ICMP Time Exceeded at 0."),
            _mcq(1, "easy", 1, "Which transport protocol offers connectionless, low-overhead best-effort datagram delivery?", [("a", "TCP"), ("b", "UDP"), ("c", "SCTP"), ("d", "FTP")], "b", "UDP omits connection setup, retransmissions, and congestion control."),
            _tf(1, "easy", 1, "TCP establishes a full-duplex connection using a SYN, SYN-ACK, ACK three-way handshake.", True, "Both endpoints synchronize initial sequence numbers during the three-way exchange."),
            _mcq(1, "medium", 2, "In TCP congestion control, how does congestion window size (cwnd) behave during Slow Start before ssthresh?", [("a", "Decreases linearly"), ("b", "Grows exponentially per RTT"), ("c", "Remains fixed at 1 MSS"), ("d", "Resets after every ACK")], "b", "Each received ACK increases cwnd by 1 MSS, effectively doubling cwnd each round-trip."),
            _mcq(1, "hard", 3, "What distinguishes TCP flow control from TCP congestion control?", [("a", "Flow control protects the receiver's buffer; congestion control protects shared network links"), ("b", "Flow control runs at Layer 2 only"), ("c", "Congestion control ignores packet loss"), ("d", "Both adjust only the IP TTL field")], "a", "Receiver advertised window rwnd caps buffer overflow while cwnd reacts to network congestion."),
            _tf(2, "medium", 2, "An authoritative DNS lookup commonly uses UDP port 53 for standard short queries and answers.", True, "UDP avoids handshake overhead for small DNS request/response packets."),
            _mcq(2, "hard", 3, "During a TLS 1.3 handshake, what mechanism provides forward secrecy if a server's long-term private key leaks later?", [("a", "Static RSA key transport"), ("b", "Ephemeral Diffie-Hellman (ECDHE) key exchange"), ("c", "Plaintext session tickets"), ("d", "Base64 header encoding")], "b", "Ephemeral session keys are discarded after the connection ends."),
        ],
    },
    {
        "slug": "swe",
        "title": "Software Engineering & Architecture",
        "short": "SWE",
        "description": "Requirements engineering, modular monoliths and clean architecture, SOLID design patterns, automated testing pyramids, and CI/CD delivery.",
        "topics": [
            ("Requirements & Domain Modeling", "Functional vs non-functional specs, use cases, bounded contexts, and ADRs.", ["SRS Elicitation & Non-Functional SLAs", "Bounded Contexts & ADRs"]),
            ("Design Patterns & Clean Architecture", "SOLID principles, dependency inversion, transactional outbox, and modularity.", ["SOLID Principles & Layer Boundaries", "Service Patterns & Durable Outbox"]),
            ("Testing Strategy & CI/CD Delivery", "Unit/integration/E2E pyramids, regression suites, and blue-green deployments.", ["Test Pyramids & Mocking Discipline", "CI/CD Pipelines & Safe Rollbacks"]),
        ],
        "questions": [
            _mcq(0, "easy", 1, "Which type of requirement specifies response latency, availability SLAs, or encryption standards?", [("a", "User story stub"), ("b", "Non-functional quality requirement"), ("c", "Database seed script"), ("d", "UI wireframe label")], "b", "Non-functional requirements define system quality attributes and constraints."),
            _tf(0, "easy", 1, "Architecture Decision Records (ADRs) capture the context, trade-offs, and rationale behind major design choices.", True, "ADRs preserve institutional memory so teams understand why decisions were made."),
            _mcq(0, "medium", 2, "In layered clean architecture, dependency direction should flow:", [("a", "From domain entities outward to HTTP controllers"), ("b", "From outer delivery/route layers inward toward domain services"), ("c", "Cyclically across sibling endpoints"), ("d", "Directly from SQL tables to React components")], "b", "Keeping domain logic independent of delivery frameworks eases testing and evolution."),
            _mcq(1, "easy", 1, "What does the 'S' in SOLID stand for?", [("a", "Stateful Serialization"), ("b", "Single Responsibility Principle"), ("c", "Static Subclassing"), ("d", "Synchronous Signaling")], "b", "Each module or class should have one cohesive reason to change."),
            _mcq(1, "medium", 2, "Why does the Transactional Outbox pattern persist domain events inside the same database transaction as state updates?", [("a", "To compress JSON payloads"), ("b", "To guarantee atomic event creation without dual-write inconsistency"), ("c", "To bypass authentication checks"), ("d", "To disable SQL constraints")], "b", "Atomic DB commit guarantees events are never lost if downstream processing lags."),
            _tf(1, "medium", 2, "The Dependency Inversion Principle states that high-level policy modules should depend on abstractions rather than concrete details.", True, "Interfaces decouple business rules from specific storage or external drivers."),
            _mcq(1, "hard", 3, "Compared with early distributed microservices, a well-structured modular monolith mainly reduces what cost?", [("a", "Type safety"), ("b", "Network serialization, distributed tracing, and deployment coordination overhead"), ("c", "Unit test coverage"), ("d", "Schema normalization")], "b", "In-process module boundaries preserve cleanliness without premature network hops."),
            _mcq(2, "easy", 1, "Which tier of the testing pyramid should run fastest and make up the largest count of automated tests?", [("a", "Manual exploratory QA"), ("b", "Unit tests"), ("c", "Full browser E2E suites"), ("d", "Load soak tests")], "b", "Isolated unit tests execute rapidly and pinpoint regressions precisely."),
            _tf(2, "hard", 3, "Idempotent database migrations and backward-compatible schema rollouts allow zero-downtime deployments.", True, "Expand-and-contract migrations let old and new app instances coexist safely."),
            _mcq(2, "hard", 3, "Why should API endpoints delegate multi-step domain state transitions to dedicated service methods?", [("a", "FastAPI forbids database imports in routers"), ("b", "So transactional boundaries, authorization invariants, and reuse stay testable in one place"), ("c", "To skip Pydantic schema validation"), ("d", "To disable HTTP status codes")], "b", "Centralizing business invariants in services prevents drift across callers."),
        ],
    },
    {
        "slug": "compilers",
        "title": "Compiler Construction",
        "short": "Compilers",
        "description": "Lexical analysis with finite automata, top-down LL(1) and bottom-up LR parsing, semantic type checking, and three-address IR optimization.",
        "topics": [
            ("Lexical Analysis & Finite Automata", "Regular expressions, Thompson NFA construction, subset DFA conversion, and lexers.", ["Regex, NFA & Subset Construction", "Scanner Tokens & Error Recovery"]),
            ("Syntax Analysis (LL & LR Parsing)", "Context-free grammars, left-recursion elimination, FIRST/FOLLOW sets, and LR tables.", ["LL(1) Parsing, FIRST & FOLLOW", "Bottom-Up LR & Shift-Reduce Conflicts"]),
            ("Semantic Analysis & Code Optimization", "AST symbol tables, type checking, three-address IR, and dead-code elimination.", ["Symbol Tables & Attribute Grammars", "Three-Address IR & Loop Optimization"]),
        ],
        "questions": [
            _mcq(0, "easy", 1, "What is the primary output stream produced by the lexical analyzer (scanner) of a compiler?", [("a", "Machine opcodes"), ("b", "Tokens paired with lexeme/attribute values"), ("c", "Linked object files"), ("d", "Register allocation graphs")], "b", "The scanner groups raw characters into classified tokens for the parser."),
            _tf(0, "easy", 1, "Every language recognized by a Non-deterministic Finite Automaton (NFA) can also be recognized by a DFA.", True, "Subset construction converts any NFA into an equivalent Deterministic Finite Automaton."),
            _mcq(0, "medium", 2, "Why do programming language lexers apply the 'longest match' (maximal munch) rule?", [("a", "To reduce symbol table RAM"), ("b", "So identifiers like 'ifelse' or operators like '==' are not split prematurely"), ("c", "To bypass comments"), ("d", "To eliminate type checking")], "b", "Maximal munch prevents prefixes of longer tokens from being emitted separately."),
            _mcq(1, "easy", 1, "Which grammar issue causes infinite recursion in naive recursive-descent top-down parsers?", [("a", "Right recursion"), ("b", "Immediate or indirect left recursion"), ("c", "Nullable terminals"), ("d", "Unary operators")], "b", "A non-terminal expanding immediately to itself on the left loops without consuming input."),
            _mcq(1, "medium", 2, "What condition defines an unambiguous LL(1) predictive parsing table?", [("a", "Every grammar rule has four tokens"), ("b", "Each (Non-terminal, Lookahead) cell contains at most one production"), ("c", "No epsilon rules exist"), ("d", "Shift-reduce conflicts exceed 1")], "b", "A single lookahead token must uniquely select the next production."),
            _tf(1, "medium", 2, "A shift-reduce parser maintains a stack of grammar symbols and decides between shifting input or reducing a handle.", True, "Handles on top of the parse stack match right-hand sides of productions."),
            _mcq(1, "hard", 3, "If production A -> alpha B beta exists, what can appear in FOLLOW(A) whenever beta derives epsilon?", [("a", "Only terminal EOF"), ("b", "Every terminal in FOLLOW(A) is included in FOLLOW(B) too"), ("c", "Only keywords"), ("d", "FIRST(alpha)")], "b", "When beta vanishes, anything valid after A may follow B directly."),
            _mcq(2, "easy", 1, "Which compiler phase verifies scope rules, identifier declarations, and operand type compatibility?", [("a", "Lexical scanning"), ("b", "Semantic analysis"), ("c", "Peephole assembly"), ("d", "Dynamic linking")], "b", "Semantic analysis traverses the AST using a scoped symbol table."),
            _tf(2, "hard", 3, "In Static Single Assignment (SSA) intermediate form, every variable is assigned exactly once.", True, "SSA simplifies data-flow analyses like constant propagation and dead-code removal."),
            _mcq(2, "hard", 3, "Loop-invariant code motion improves runtime performance by:", [("a", "Unrolling recursive calls infinitely"), ("b", "Hoisting expressions whose operands stay constant across iterations outside the loop"), ("c", "Removing base pointers"), ("d", "Converting ASTs to regexes")], "b", "Computing invariant expressions once in the pre-header avoids repeated work."),
        ],
    },
    {
        "slug": "ml",
        "title": "Machine Learning Foundations",
        "short": "ML",
        "description": "Supervised and unsupervised learning theory covering gradient optimization, regularization, decision trees, neural nets, and cross-validation metrics.",
        "topics": [
            ("Supervised Learning & Optimization", "Linear/logistic regression, loss surfaces, gradient descent, and feature scaling.", ["Linear Regression & Gradient Descent", "Logistic Classification & Cross-Entropy"]),
            ("Generalization, Bias-Variance & Ensembles", "Overfitting diagnosis, L1/L2 regularization, k-fold CV, and random forests.", ["Bias-Variance Tradeoff & Regularization", "Decision Trees, Bagging & Boosting"]),
            ("Neural Networks & Evaluation Metrics", "Backpropagation, ReLU activations, precision/recall/ROC-AUC, and clustering.", ["MLPs, Activations & Backpropagation", "Precision-Recall, ROC-AUC & K-Means"]),
        ],
        "questions": [
            _mcq(0, "easy", 1, "Which loss function is standard for binary logistic regression classifiers?", [("a", "Hinge loss squared"), ("b", "Binary cross-entropy (log loss)"), ("c", "K-means inertia"), ("d", "Cosine similarity")], "b", "Binary cross-entropy measures divergence between predicted probabilities and true labels."),
            _tf(0, "easy", 1, "Feature standardization helps gradient descent converge more smoothly when input features span different scales.", True, "Normalized scales prevent elongated loss contours that oscillate during updates."),
            _mcq(0, "medium", 2, "What happens when the learning rate in gradient descent is set excessively large?", [("a", "Weights freeze at zero"), ("b", "Updates overshoot minima and loss can diverge"), ("c", "Variance drops to zero"), ("d", "Validation splits double")], "b", "Large step sizes jump across the valley walls instead of descending."),
            _mcq(1, "easy", 1, "A model achieving 99% training accuracy but 58% validation accuracy is exhibiting:", [("a", "High bias (underfitting)"), ("b", "High variance (overfitting)"), ("c", "Data leakage"), ("d", "Convex convergence")], "b", "Overfitting memorizes training noise and fails to generalize to unseen data."),
            _mcq(1, "medium", 2, "How does L1 (Lasso) regularization differ characteristically from L2 (Ridge) regularization?", [("a", "L1 encourages exact zero weights for feature sparsity"), ("b", "L1 requires categorical labels only"), ("c", "L2 removes all hidden layers"), ("d", "L2 increases model variance")], "a", "The diamond L1 constraint geometry hits coordinate axes cleanly, zeroing weak features."),
            _tf(1, "medium", 2, "Why should preprocessing statistics like mean and variance be fit solely on training folds rather than the full dataset?", True, "Fitting scalers on validation/test rows leaks target-distribution information."),
            _mcq(1, "hard", 3, "Gradient boosting builds an ensemble primarily by:", [("a", "Averaging independent deep trees grown in parallel"), ("b", "Sequentially training weak learners on negative loss gradients (residuals) of prior models"), ("c", "Dropping half the training labels"), ("d", "Clustering weights with k-means")], "b", "Boosting reduces bias iteratively by correcting residual errors."),
            _mcq(2, "easy", 1, "Why are non-linear activation functions like ReLU essential between hidden layers of a neural network?", [("a", "Without non-linearity, stacked affine layers collapse into one linear transformation"), ("b", "They compress PNG images"), ("c", "They replace loss functions"), ("d", "They force integer weights")], "a", "Compositions of purely linear matrices can only express linear boundaries."),
            _tf(2, "hard", 3, "On highly imbalanced datasets where positive fraud cases are 0.5%, accuracy alone is misleading; Precision-Recall and F1 are far more informative.", True, "Predicting the majority class everywhere yields 99.5% accuracy with zero fraud recall."),
            _mcq(2, "hard", 3, "During backpropagation, the chain rule propagates gradients:", [("a", "From input features forward to logits"), ("b", "Backward from the scalar loss through each layer's local Jacobian/derivative"), ("c", "Only across bias vectors"), ("d", "Without storing forward activations")], "b", "Reverse-mode autodiff reuses intermediate activations to compute parameter gradients efficiently."),
        ],
    },
    {
        "slug": "distributed",
        "title": "Distributed Systems & Cloud Computing",
        "short": "Distributed",
        "description": "Logical clocks, failure detectors, Raft consensus, partitioned replication, CAP/PACELC trade-offs, and cloud-native idempotency.",
        "topics": [
            ("Time, Clocks & Ordering", "Network partitions, Lamport timestamps, vector clocks, and causal happens-before.", ["Partial Failures & Network Partitions", "Lamport & Vector Logical Clocks"]),
            ("Replication & Consensus Protocols", "Leader-follower replication, quorum reads/writes, Raft leader election, and log safety.", ["Quorums, CAP & Eventual Consistency", "Raft Consensus & Log Replication"]),
            ("Idempotency & Fault-Tolerant Queues", "At-least-once delivery, deduplication keys, backpressure, and distributed locks.", ["Idempotent Consumers & Advisory Locks", "Retries, Jitter & Circuit Breakers"]),
        ],
        "questions": [
            _mcq(0, "easy", 1, "Why are physical wall clocks unreliable alone for ordering events across independent servers?", [("a", "CPUs lack arithmetic units"), ("b", "Quartz clock drift and NTP jumps cause skew between nodes"), ("c", "TCP encrypts timestamps"), ("d", "Disks store only integers")], "b", "Asynchronous clock skew prevents strict physical synchronization across machines."),
            _tf(0, "medium", 2, "If event A causes event B across messages, Lamport timestamps guarantee L(A) < L(B).", True, "Lamport clocks preserve causal happens-before ordering in one direction."),
            _mcq(0, "hard", 3, "What advantage do vector clocks have over scalar Lamport timestamps?", [("a", "Fixed 1-byte overhead"), ("b", "They detect whether two events are causally related or genuinely concurrent"), ("c", "They eliminate message passing"), ("d", "They synchronize GPS hardware")], "b", "Comparing vector components distinguishes causal ancestry from concurrency."),
            _mcq(1, "easy", 1, "Under the CAP theorem, when a network partition splits a distributed data store, it must trade off between:", [("a", "CPU and RAM"), ("b", "Linearizable Consistency and Total Availability"), ("c", "Encryption and Logging"), ("d", "Disk size and Bandwidth")], "b", "Partitioned nodes cannot simultaneously guarantee linearizable reads and 100% availability."),
            _tf(1, "medium", 2, "In a 5-node Raft cluster, at least 3 nodes (a majority quorum) must agree to elect a leader or commit a log entry.", True, "Any two majorities of 3 out of 5 overlap on at least one node."),
            _mcq(1, "medium", 2, "In Dynamo-style quorum replication with N replicas, W write quorum, and R read quorum, what condition enforces read-your-writes overlap?", [("a", "W + R < N"), ("b", "W + R > N"), ("c", "W == 0"), ("d", "R == 1 and N == 5")], "b", "Whenever W + R > N, the read set is guaranteed to intersect the latest write quorum."),
            _mcq(1, "hard", 3, "How does Raft prevent split-vote stalemates when multiple followers become candidates simultaneously?", [("a", "Restarting all routers"), ("b", "Using randomized election timeouts per node"), ("c", "Selecting the highest IP statically"), ("d", "Dropping AppendEntries RPCs")], "b", "Randomized timeouts stagger candidates so one usually wins majority votes cleanly."),
            _mcq(2, "easy", 1, "Why must consumers of an at-least-once message queue process events idempotently?", [("a", "Messages can be delivered more than once after timeouts or worker restarts"), ("b", "JSON parses twice automatically"), ("c", "SQL requires uppercase keys"), ("d", "HTTP GET mutates state")], "a", "Network retries and crash recovery create duplicate deliveries."),
            _tf(2, "medium", 2, "Adding random jitter to exponential retry backoff helps prevent synchronized thundering-herd spikes.", True, "Jitter spreads retry storms evenly across time when an upstream recovers."),
            _mcq(2, "hard", 3, "PostgreSQL's FOR UPDATE SKIP LOCKED helps concurrent outbox workers by:", [("a", "Dropping uncommitted transactions"), ("b", "Allowing each worker to claim distinct unlocked pending rows without blocking on other workers"), ("c", "Disabling ACID isolation"), ("d", "Broadcasting events over UDP")], "b", "Workers skip locked rows in flight and pull the next available work items immediately."),
        ],
    },
    {
        "slug": "security",
        "title": "Cybersecurity & Cryptography",
        "short": "Security",
        "description": "Applied symmetric/asymmetric cryptography, password hashing, JWT/RBAC defense-in-depth, OWASP Top 10 mitigations, and audit logging.",
        "topics": [
            ("Applied Cryptography & Integrity", "AES-GCM authenticated encryption, SHA-256 hashing, HMAC signatures, and key management.", ["Symmetric & Asymmetric Primitives", "Password Hashing (bcrypt/Argon2)"]),
            ("Authentication, Sessions & RBAC", "JWT validation, token rotation, least privilege, and server-side ownership checks.", ["JWT Lifecycle & Refresh Rotation", "RBAC & Course-Scope Authorization"]),
            ("Application Hardening & OWASP Defense", "SQL injection defense, XSS sanitization, CSRF protection, and immutable audit trails.", ["Injection, XSS & Path Traversal Defense", "Security Audit Logging & Secrets"]),
        ],
        "questions": [
            _mcq(0, "easy", 1, "Why should user passwords be stored using slow salted functions like bcrypt or Argon2 instead of plain SHA-256?", [("a", "SHA-256 only accepts numbers"), ("b", "Adaptive work factors and per-user salts thwart rainbow tables and GPU brute-forcing"), ("c", "bcrypt allows plaintext reversal"), ("d", "Salts shorten JWTs")], "b", "Work-factor memory/CPU cost slows offline cracking by orders of magnitude."),
            _tf(0, "easy", 1, "Authenticated encryption modes like AES-GCM protect both confidentiality and ciphertext integrity against tampering.", True, "An authentication tag detects any bit-flip modification before decryption is trusted."),
            _mcq(0, "medium", 2, "What property differentiates a cryptographic HMAC from a plain unkeyed hash of a message?", [("a", "HMAC produces 8-bit outputs"), ("b", "HMAC incorporates a shared secret key so attackers cannot forge valid tags"), ("c", "HMAC runs without CPU"), ("d", "HMAC hides message length to zero")], "b", "Without the secret key, third parties cannot compute a valid MAC."),
            _mcq(1, "easy", 1, "Which OWASP risk occurs when an API verifies a valid login token but fails to check whether the user owns the requested resource ID?", [("a", "Buffer overread"), ("b", "Broken Object Level Authorization (BOLA / IDOR)"), ("c", "DNS spoofing"), ("d", "Clickjacking")], "b", "Every endpoint must verify ownership/role scope in addition to authentication."),
            _tf(1, "medium", 2, "Signing a JWT with HS256 ensures integrity of its claims against tampering, not confidentiality of payload fields unless encrypted.", True, "Base64Url-encoded JWT headers and claims remain readable to anyone holding the token."),
            _mcq(1, "medium", 2, "Why should refresh tokens be short-scoped, rotated, or revocable while access tokens stay short-lived?", [("a", "Access tokens are stateless so shorter TTL limits exposure window if stolen"), ("b", "Browsers block tokens older than 1 minute"), ("c", "Databases refuse UUIDs"), ("d", "CORS disables headers")], "a", "Short access-token lifespans reduce damage from leaked bearer tokens."),
            _mcq(1, "hard", 3, "Enforcing that teacher role actors only edit courses linked in course_teachers enforces which security principle?", [("a", "Security through obscurity"), ("b", "Principle of Least Privilege"), ("c", "Open relay routing"), ("d", "Weak entropy")], "b", "Actors hold permissions strictly for their assigned scope rather than global data."),
            _mcq(2, "easy", 1, "What is the primary reliable defense against SQL injection in relational backends?", [("a", "Blacklisting the word SELECT in JavaScript"), ("b", "Parameterized queries / ORM bind variables"), ("c", "HTML entity encoding"), ("d", "Disabling indexes")], "b", "Bind parameters keep user input strictly separated from SQL command grammar."),
            _tf(2, "hard", 3, "Resolving uploaded file paths with Path.resolve().is_relative_to(root_dir) prevents '..' directory traversal writes.", True, "Canonical path prefix verification blocks escapes outside the designated media directory."),
            _mcq(2, "hard", 3, "Which practice keeps production security audit logs trustworthy during incident investigation?", [("a", "Allowing users to DELETE their own failed-login records"), ("b", "Recording append-only actor, action, outcome, and masked metadata without secrets or raw PII"), ("c", "Storing raw bearer JWTs in log lines"), ("d", "Logging only HTTP 200 responses")], "b", "Sanitized append-only trails support forensics without creating secondary secret leaks."),
        ],
    },
    {
        "slug": "web",
        "title": "Web Engineering & Full-Stack Systems",
        "short": "Web",
        "description": "Modern TypeScript/React 19 component state, REST API contracts with Pydantic, Express reverse proxies, multipart streaming, and responsive UI.",
        "topics": [
            ("Frontend Architecture (React & TypeScript)", "Hooks lifecycle, strict TS contracts, accessible UI controls, and state hydration.", ["React 19 State, Effects & Refs", "Strict TypeScript & Responsive Tailwind UI"]),
            ("Backend REST Contracts & Validation", "FastAPI routers, Pydantic v2 schemas, semantic HTTP codes, and CORS boundaries.", ["FastAPI Dependency Injection & Pydantic", "HTTP Semantics (401/403/409/422)"]),
            ("Proxies, Auth Headers & File Streaming", "Express reverse proxying, multipart uploads, Content-Disposition downloads, and CSP.", ["Express Reverse Proxies & Auth Refresh", "Multipart Uploads & Blob Downloads"]),
        ],
        "questions": [
            _mcq(0, "easy", 1, "Why should callback refs or cleanup functions be used inside React useEffect hooks managing timers or subscriptions?", [("a", "React forbids state in components"), ("b", "To avoid stale closures and prevent leaked intervals across unmounts or state changes"), ("c", "To bypass TypeScript checks"), ("d", "To disable browser caching")], "b", "Cleaning up intervals/listeners prevents memory leaks and stale ticks."),
            _tf(0, "easy", 1, "Strict TypeScript catches mismatched API payload property names at compile time before runtime.", True, "Static interfaces enforce field names and optionality across UI and API layers."),
            _mcq(0, "medium", 2, "In React rendering lists of interactive cards, what must every element's key prop provide?", [("a", "A random Math.random() number per render"), ("b", "A stable, unique identifier matching the underlying domain item"), ("c", "Always the array length"), ("d", "An empty string")], "b", "Stable keys let React reconcile DOM state accurately across updates."),
            _mcq(1, "easy", 1, "Which HTTP status code appropriately signals domain/semantic validation failures such as a cycle or unpublished course restriction?", [("a", "200 OK"), ("b", "422 Unprocessable Entity"), ("c", "301 Moved Permanently"), ("d", "501 Not Implemented")], "b", "422 indicates syntactically valid input rejected by domain rules."),
            _tf(1, "medium", 2, "Keeping FastAPI route handlers thin and delegating transactions to service classes improves testability and avoids duplicate logic.", True, "Service modules encapsulate DB transactions and authorization cleanly."),
            _mcq(1, "medium", 2, "Pydantic v2 models configured with from_attributes=True enable:", [("a", "Direct serializing from SQLAlchemy ORM object attributes"), ("b", "Automatic SQL table deletion"), ("c", "Client-side CSS compilation"), ("d", "Skipping JSON encoding")], "a", "Pydantic reads attributes straight from ORM instances into validated response schemas."),
            _mcq(1, "hard", 3, "When single-page apps store JSON columns on SQLAlchemy models, why is flag_modified(obj, 'col') needed after mutating a nested list in place?", [("a", "SQLite locks reads otherwise"), ("b", "SQLAlchemy's default dirty-tracking compares top-level object identity and may miss in-place nested mutations"), ("c", "It encrypts the JSON"), ("d", "FastAPI strips lists without it")], "b", "Reassigning or calling flag_modified ensures the ORM flushes updated JSON on commit."),
            _mcq(2, "easy", 1, "When sending FormData file uploads via browser fetch(), why should you avoid hardcoding Content-Type: application/json?", [("a", "The browser must automatically generate the multipart/form-data boundary header"), ("b", "Browsers disallow POST with headers"), ("c", "FastAPI only reads XML"), ("d", "GET requests carry files")], "a", "Letting fetch compute the multipart boundary prevents server parsing failures."),
            _tf(2, "hard", 3, "Returning raw binary downloads through authenticated fetch + Blob URL keeps bearer Authorization headers intact without exposing JWTs in URL query strings.", True, "Tokens remain inside Authorization headers instead of leaking in browser history or proxy logs."),
            _mcq(2, "hard", 3, "If an Express proxy calls req.body JSON middleware before forwarding multipart/form-data to FastAPI, what breaks?", [("a", "CSS dark mode"), ("b", "Multipart streams fail or corrupt if body parsers alter or omit non-JSON Content-Type bodies"), ("c", "React keys duplicate"), ("d", "SQLite ignores booleans")], "b", "Raw binary streams must pass through untouched for non-JSON requests."),
        ],
    },
]


def _build_canonical_courses() -> List[Dict[str, Any]]:
    """Expand compact course specs into full CANONICAL_COURSES structures with deterministic IDs."""
    thresholds = [Decimal("0.7000"), Decimal("0.7500"), Decimal("0.8000")]
    courses: List[Dict[str, Any]] = []

    for cspec in _COURSE_SPECS:
        slug = cspec["slug"]
        course_id = _det_id(f"course:{slug}")
        topics_list: List[Dict[str, Any]] = []
        topic_ids: List[uuid.UUID] = []

        for t_idx, (t_title, t_desc, lesson_titles) in enumerate(cspec["topics"]):
            topic_id = _det_id(f"topic:{slug}:{t_idx}")
            topic_ids.append(topic_id)
            lessons_list: List[Dict[str, Any]] = []
            for l_idx, l_title in enumerate(lesson_titles):
                lesson_id = _det_id(f"lesson:{slug}:{t_idx}:{l_idx}")
                res_list: List[Dict[str, Any]] = []

                if t_idx == 0 and l_idx == 0:
                    guide_id = _det_id(f"resource:{slug}:guide")
                    res_list.append(
                        {
                            "id": guide_id,
                            "title": f"{cspec['short']} Core Concepts Study Guide",
                            "type": "markdown",
                            "content_or_url": (
                                f"# {cspec['title']} — Study Guide\n\n"
                                f"**Instructor:** Mam Faryal\n\n"
                                + "\n".join(
                                    f"{idx}. **{t[0]}** — {t[1]}"
                                    for idx, t in enumerate(cspec["topics"], start=1)
                                )
                            ),
                        }
                    )
                    pdf_id = _det_id(f"resource:{slug}:pdf")
                    pdf_lines = [
                        f"Course: {cspec['title']} ({cspec['short']})",
                        "Instructor: Mam Faryal",
                        "",
                        "Syllabus Units:",
                        *[f"  {idx}. {t[0]}" for idx, t in enumerate(cspec["topics"], start=1)],
                        "",
                        f"Summary: {cspec['description'][:95]}",
                    ]
                    res_list.append(
                        {
                            "id": pdf_id,
                            "title": f"{cspec['short']} Lecture Notes (PDF)",
                            "type": "document",
                            "filename": f"{slug}_lecture_notes.pdf",
                            "file_bytes": _build_minimal_pdf(f"{cspec['title']} - Lecture Notes", pdf_lines),
                        }
                    )
                elif t_idx == 0 and l_idx == 1:
                    brief_id = _det_id(f"resource:{slug}:brief")
                    brief_text = (
                        f"# {cspec['title']} — Assignment & Practice Brief\n\n"
                        f"Prepared by **Mam Faryal**.\n\n"
                        f"## Syllabus Focus\n"
                        + "\n".join(f"- **{t[0]}**: {t[1]}" for t in cspec["topics"])
                        + "\n\n## Practice Objectives\n"
                        "- Complete the Diagnostic Baseline to calibrate mastery.\n"
                        "- Complete the Adaptive Practice Assignment and Graded Course Final.\n"
                    )
                    res_list.append(
                        {
                            "id": brief_id,
                            "title": f"{cspec['short']} Assignment & Practice Brief",
                            "type": "document",
                            "filename": f"{slug}_assignment_brief.md",
                            "file_bytes": brief_text.encode("utf-8"),
                        }
                    )

                lessons_list.append(
                    {
                        "id": lesson_id,
                        "title": l_title,
                        "order": l_idx + 1,
                        "description": (
                            f"### {l_title}\n\n"
                            f"Part of **{t_title}** in *{cspec['title']}*.\n\n"
                            "- Download or read the attached study materials below.\n"
                            f"- Complete assessments to build mastery toward `{int(thresholds[t_idx] * 100)}%`."
                        ),
                        "resources": res_list,
                    }
                )

            topics_list.append(
                {
                    "id": topic_id,
                    "title": t_title,
                    "description": t_desc,
                    "order": t_idx + 1,
                    "mastery_threshold": thresholds[t_idx],
                    "prerequisites": [topic_ids[t_idx - 1]] if t_idx > 0 else [],
                    "lessons": lessons_list,
                }
            )

        questions_list: List[Dict[str, Any]] = []
        for q_idx, qspec in enumerate(cspec["questions"]):
            q_id = _det_id(f"question:{slug}:{q_idx}")
            questions_list.append(
                {
                    "id": q_id,
                    "topic_id": topic_ids[qspec["topic_idx"]],
                    **{k: v for k, v in qspec.items() if k != "topic_idx"},
                }
            )

        assessments_list = [
            {
                "id": _det_id(f"assessment:{slug}:diagnostic"),
                "title": f"{cspec['short']} — Diagnostic Baseline",
                "type": "diagnostic",
                "topic_id": topic_ids[0],
                "instructions": "Baseline readiness check covering foundational concepts in Topic 1.",
                "time_limit_minutes": 15,
                "max_attempts": 3,
                "passing_score_percent": 60,
                "question_indices": [0, 1, 2],
            },
            {
                "id": _det_id(f"assessment:{slug}:adaptive"),
                "title": f"{cspec['short']} — Adaptive Practice Assignment",
                "type": "adaptive",
                "topic_id": topic_ids[1],
                "instructions": "Adaptive assignment scaling question difficulty across core syllabus concepts.",
                "time_limit_minutes": 20,
                "max_attempts": 5,
                "passing_score_percent": 70,
                "question_indices": [3, 4, 5, 6],
            },
            {
                "id": _det_id(f"assessment:{slug}:final"),
                "title": f"{cspec['short']} — Graded Course Assignment & Final",
                "type": "final",
                "topic_id": None,
                "instructions": "Comprehensive course assignment evaluating mastery across all three syllabus units.",
                "time_limit_minutes": 30,
                "max_attempts": 2,
                "passing_score_percent": 70,
                "question_indices": [2, 5, 7, 8, 9],
            },
        ]

        courses.append(
            {
                "id": course_id,
                "title": cspec["title"],
                "description": cspec["description"],
                "status": "published",
                "topics": topics_list,
                "questions": questions_list,
                "assessments": assessments_list,
            }
        )

    return courses


CANONICAL_COURSES = _build_canonical_courses()


def _write_seed_media_file(
    resource_id: uuid.UUID,
    course_id: uuid.UUID,
    lesson_id: uuid.UUID,
    filename: str,
    file_bytes: bytes,
) -> Tuple[str, int]:
    """Write a deterministic seed study file under settings.media_root_path/resources."""
    safe_name = MediaService.sanitize_filename(filename)
    stored_name = f"{resource_id.hex}_{safe_name}"
    media_root = settings.media_root_path.resolve()
    dest_dir = (media_root / "resources" / str(course_id) / str(lesson_id)).resolve()
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest_path = (dest_dir / stored_name).resolve()
    if not dest_path.exists():
        dest_path.write_bytes(file_bytes)
    storage_uri = f"{MEDIA_URI_PREFIX}resources/{course_id}/{lesson_id}/{stored_name}"
    return storage_uri, dest_path.stat().st_size


def _seed_badges_and_challenges(session: Session) -> None:
    """Idempotently ensure canonical badges and challenges exist."""
    for b_data in CANONICAL_BADGES:
        existing = session.get(Badge, b_data["id"])
        if not existing:
            session.add(Badge(**b_data))

    for ch_data in CANONICAL_CHALLENGES:
        existing = session.get(Challenge, ch_data["id"])
        if not existing:
            session.add(Challenge(**ch_data))

    session.commit()


def _seed_courses(session: Session, teacher_user: Optional[User]) -> None:
    """Idempotently seed canonical courses, topics, DAG edges, lessons, resources, questions, and assessments."""
    for c_data in CANONICAL_COURSES:
        course = session.get(Course, c_data["id"])
        if not course:
            course = Course(
                id=c_data["id"],
                title=c_data["title"],
                description=c_data["description"],
                status=c_data["status"],
                creator_id=teacher_user.id if teacher_user else None,
            )
            session.add(course)
            session.flush()
            logger.info("Seeded canonical course: %s", c_data["title"])

        if teacher_user:
            assignment = session.scalars(
                select(CourseTeacher).where(
                    CourseTeacher.course_id == course.id,
                    CourseTeacher.teacher_id == teacher_user.id,
                )
            ).first()
            if not assignment:
                session.add(CourseTeacher(course_id=course.id, teacher_id=teacher_user.id))

        # Seed topics, lessons, and resources (including generated downloadable study files)
        for t_data in c_data.get("topics", []):
            topic = session.get(Topic, t_data["id"])
            if not topic:
                topic = Topic(
                    id=t_data["id"],
                    course_id=course.id,
                    title=t_data["title"],
                    description=t_data.get("description"),
                    order=t_data.get("order", 1),
                    mastery_threshold=t_data.get("mastery_threshold", Decimal("0.7500")),
                )
                session.add(topic)
                session.flush()

            for l_data in t_data.get("lessons", []):
                lesson = session.get(Lesson, l_data["id"])
                if not lesson:
                    lesson = Lesson(
                        id=l_data["id"],
                        topic_id=topic.id,
                        title=l_data["title"],
                        order=l_data.get("order", 1),
                        description=l_data.get("description"),
                    )
                    session.add(lesson)
                    session.flush()

                for r_data in l_data.get("resources", []):
                    resource = session.get(LearningResource, r_data["id"])
                    if "file_bytes" in r_data:
                        content_or_url, file_size_bytes = _write_seed_media_file(
                            resource_id=r_data["id"],
                            course_id=course.id,
                            lesson_id=lesson.id,
                            filename=r_data["filename"],
                            file_bytes=r_data["file_bytes"],
                        )
                    else:
                        content_or_url = r_data["content_or_url"]
                        file_size_bytes = None

                    if not resource:
                        session.add(
                            LearningResource(
                                id=r_data["id"],
                                lesson_id=lesson.id,
                                title=r_data["title"],
                                type=r_data["type"],
                                content_or_url=content_or_url,
                                file_size_bytes=file_size_bytes,
                            )
                        )

        # Seed topic prerequisites
        for t_data in c_data.get("topics", []):
            for prereq_id in t_data.get("prerequisites", []):
                edge = session.scalars(
                    select(TopicPrerequisite).where(
                        TopicPrerequisite.topic_id == t_data["id"],
                        TopicPrerequisite.prerequisite_topic_id == prereq_id,
                    )
                ).first()
                if not edge:
                    session.add(
                        TopicPrerequisite(
                            topic_id=t_data["id"],
                            prerequisite_topic_id=prereq_id,
                        )
                    )

        # Seed approved question bank items
        seeded_questions: List[Question] = []
        for q_data in c_data.get("questions", []):
            question = session.get(Question, q_data["id"])
            if not question:
                question = Question(
                    id=q_data["id"],
                    course_id=course.id,
                    topic_id=q_data["topic_id"],
                    author_id=teacher_user.id if teacher_user else None,
                    type=q_data["type"],
                    difficulty=q_data["difficulty"],
                    points=q_data["points"],
                    prompt=q_data["prompt"],
                    explanation=q_data.get("explanation"),
                    status="approved",
                    source="teacher",
                    version=1,
                    payload=q_data["payload"],
                    answer_key=q_data["answer_key"],
                )
                session.add(question)
                session.flush()
            seeded_questions.append(question)

        # Seed published assessments and assignments
        for a_data in c_data.get("assessments", []):
            selected_qs = [seeded_questions[idx] for idx in a_data["question_indices"]]
            total_points = sum(q.points for q in selected_qs)
            asm = session.get(Assessment, a_data["id"])
            if not asm:
                asm = Assessment(
                    id=a_data["id"],
                    course_id=course.id,
                    topic_id=a_data["topic_id"],
                    creator_id=teacher_user.id if teacher_user else None,
                    title=a_data["title"],
                    type=a_data["type"],
                    instructions=a_data.get("instructions"),
                    time_limit_minutes=a_data.get("time_limit_minutes"),
                    max_attempts=a_data.get("max_attempts"),
                    passing_score_percent=a_data.get("passing_score_percent"),
                    status="published",
                    total_points=total_points,
                )
                session.add(asm)
                session.flush()

            for ord_idx, q in enumerate(selected_qs):
                existing_link = session.scalars(
                    select(AssessmentQuestion).where(
                        AssessmentQuestion.assessment_id == asm.id,
                        AssessmentQuestion.question_id == q.id,
                    )
                ).first()
                if not existing_link:
                    session.add(
                        AssessmentQuestion(
                            assessment_id=asm.id,
                            question_id=q.id,
                            order=ord_idx,
                            points=q.points,
                            question_version=q.version,
                        )
                    )

    session.commit()


def _hash_seed_password(plain: str) -> str:
    """Generate a hashed password representation for seed accounts."""
    digest = hashlib.sha256(plain.encode("utf-8")).hexdigest()
    return f"sha256${digest}"


def seed_database(db: Optional[Session] = None) -> None:
    """Seed the database with canonical roles, 3 demo accounts, badges, challenges, and 10 full courses."""
    env = settings.ENVIRONMENT.lower()
    if env not in ("development", "test", "local"):
        logger.error(
            "ABORTED: Seeding is strictly forbidden in non-development environment '%s'.",
            env,
        )
        raise RuntimeError(
            f"Database seeding is forbidden in environment '{settings.ENVIRONMENT}'"
        )

    session = db or SessionLocal()
    try:
        # 1. Seed canonical roles
        for role_data in CANONICAL_ROLES:
            stmt = select(Role).where(Role.name == role_data["name"])
            existing_role = session.scalars(stmt).first()
            if not existing_role:
                session.add(
                    Role(
                        id=role_data["id"],
                        name=role_data["name"],
                        description=role_data["description"],
                    )
                )
                logger.info("Seeded canonical role: %s", role_data["name"])
        session.commit()

        # 2. Seed gamification badge catalog & active challenges
        _seed_badges_and_challenges(session)

        # 3. Seed the 3 canonical one-click demo accounts (Student, Teacher Mam Faryal, Admin)
        seed_dev_accounts = os.getenv("DEV_SEED_ACCOUNTS", "true").lower() == "true"
        if seed_dev_accounts:
            dev_accounts = [
                {
                    "email": "student@learnova.edu",
                    "password": "student123",
                    "full_name": "Alex Rivera",
                    "role_name": "student",
                    "department": "Computer Science",
                    "bio": "Undergraduate student specializing in software systems and algorithms.",
                },
                {
                    "email": "teacher@learnova.edu",
                    "password": "teacher123",
                    "full_name": "Mam Faryal",
                    "role_name": "teacher",
                    "department": "Computer Science & Engineering",
                    "bio": "Lead instructor across Computer Science & Engineering courses.",
                },
                {
                    "email": "admin@learnova.edu",
                    "password": "admin123",
                    "full_name": "Sarah Connor",
                    "role_name": "administrator",
                    "department": "Platform Governance",
                    "bio": "System administrator with platform governance and security audit oversight.",
                },
            ]

            for acc in dev_accounts:
                role = session.scalars(
                    select(Role).where(Role.name == acc["role_name"])
                ).first()

                if role:
                    existing_user = session.scalars(
                        select(User).where(User.email == acc["email"])
                    ).first()

                    if not existing_user:
                        user = User(
                            id=uuid.uuid4(),
                            email=acc["email"],
                            hashed_password=_hash_seed_password(acc["password"]),
                            full_name=acc["full_name"],
                            role_id=role.id,
                            is_active=True,
                        )
                        session.add(user)
                        session.flush()

                        session.add(
                            UserProfile(
                                id=uuid.uuid4(),
                                user_id=user.id,
                                bio=acc["bio"],
                                department=acc["department"],
                                preferences={"theme": "system", "emailNotifications": True},
                            )
                        )
                        if acc["role_name"] == "student":
                            session.add(
                                GamificationProfile(
                                    student_id=user.id,
                                    xp=0,
                                    level=1,
                                    streak_days=0,
                                    last_active_date=None,
                                    is_opted_in_leaderboard=False,
                                )
                            )
                        session.commit()
                        logger.info("Seeded dev %s account: %s", acc["role_name"], acc["email"])
                    else:
                        if (
                            acc["role_name"] == "student"
                            and not session.scalars(
                                select(GamificationProfile).where(
                                    GamificationProfile.student_id == existing_user.id
                                )
                            ).first()
                        ):
                            session.add(
                                GamificationProfile(
                                    student_id=existing_user.id,
                                    xp=0,
                                    level=1,
                                    streak_days=0,
                                    last_active_date=None,
                                    is_opted_in_leaderboard=False,
                                )
                            )
                            session.commit()
                        logger.info("Dev account %s already exists; skipping.", acc["email"])

        # 4. Seed 10 canonical published courses under Mam Faryal
        teacher_user = session.scalars(
            select(User).where(User.email == "teacher@learnova.edu")
        ).first()
        _seed_courses(session, teacher_user)
        logger.info("All 10 canonical courses, questions, assessments, and study media seeded.")
    except Exception as exc:
        session.rollback()
        logger.error("Seeding failed: %s", exc)
        raise
    finally:
        if db is None:
            session.close()


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    try:
        seed_database()
        print("Database seed completed.")
    except Exception as exc:
        print(f"Error: {exc}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
