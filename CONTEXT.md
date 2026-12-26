# Code Atlas

Code Atlas produces a visual explanation of a codebase that a person can explore, point at and ask questions about, with an AI agent answering those questions later.

## Language

### What a person sees

**Atlas**:
The visual explanation of one codebase as it stood at one point in time. It is updated when the codebase has changed a little, and made afresh when the codebase has changed a lot.
_Avoid_: Visualization, diagram, framework

**Map**:
The picture of a codebase's main Parts and how they connect. It is the first thing a person sees in an Atlas.
_Avoid_: Graph, overview, diagram

**Element**:
Anything in an Atlas that a person can select and ask about. Every Element stands for something real in the codebase.
_Avoid_: Node, box, component

**Part**:
An Element that stands for one main piece of the codebase on the Map.
_Avoid_: Module, service, component

**Connection**:
An Element that stands for one Part relying on or communicating with another.
_Avoid_: Edge, arrow, dependency

**Flow**:
An Element that describes something the codebase does, as an ordered series of steps. Each step happens in one Part, and is also an Element.
_Avoid_: Journey, process, sequence

**Elaboration**:
The longer explanation of a step, a Part or a piece inside it, hidden until a person asks for it. It says what the code really does there, why if somebody wrote the reason down, and what could catch someone out. Unlike an Answer, it is part of the Atlas and is written with it.
_Avoid_: Details, tooltip, description

**Anchor**:
The link from an Element to the source code it stands for.
_Avoid_: Reference, citation, source link

**Reference**:
A few lines a person copies from an Atlas to say which Flow or step they mean, for example when they want to change it. It leads to the Atlas's own entry and to the Anchor.
_Avoid_: Link, citation, bookmark

**Tour**:
The short first look around that shows a person how to use an Atlas, by pointing at real things on their own one. It is offered once on a computer, and can be repeated from the Map.
_Avoid_: Demo, tutorial, onboarding

### Asking and answering

**Question**:
Something a person wants explained. It is either about one or more Elements, or a General Question.
_Avoid_: Comment, annotation, note

**General Question**:
A Question about the codebase as a whole, not attached to any Element.
_Avoid_: Unattached question, global question

**Answer**:
An agent's reply to a Question. It stays with its Question and does not become part of the Atlas's own explanations.
_Avoid_: Response, explanation

**Question Pool**:
All the Questions asked about one codebase, both waiting and answered. An agent works through the waiting ones when the person asks it to.
_Avoid_: Queue, inbox, backlog
