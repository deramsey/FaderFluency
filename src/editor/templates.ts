import { parseLesson } from '../core';
import type { Lesson } from '../core';
import { blankLesson } from './state';

const sampleModules = (import.meta as unknown as { glob(pattern: string, options: object): Record<string, string> })
  .glob('../../examples/*.fader', { eager: true, query: '?raw', import: 'default' });

export const getBlankLesson = (): Lesson => blankLesson();
export function annotatedProceduralTemplate(): Lesson {
  return parseLesson(`@title Annotated procedure
@strategy backward
@problem Describe the main procedure in clear steps.

@step State the first action
@why Explain the reason for this action.
@explain Why does this action come first?
@hint Look for the setup step.
@work Complete the setup action.

@step Apply the method
@why This is the main operation.
@hint Apply one rule at a time.
@work Carry out the method.

@step Check the result
@why Checking catches a mistaken result.
@work Verify the result against the problem.
`).lesson;
}
export function annotatedWebTemplate(): Lesson {
  return parseLesson(`@title Annotated web form
@subject JavaScript
@strategy backward
@extra mistake
@problem Make a form submission show an error for an empty field.

@step Set up the HTML skeleton
@pin
@why Keeping the structure stable makes the behavior easier to isolate.
@work <form id="signup"><input name="email"><button>Submit</button></form>

@step Select the form
@why You need a reference before attaching behavior.
@work const form = document.querySelector('#signup');

@step Prevent the default submit
@hint The browser submits and reloads by default.
@wrong form.submit();
@wrong-why Calling submit bypasses the submit event and validation.
@check answer e.preventDefault()
@work e.preventDefault();
`).lesson;
}
export function sampleLessons(): Array<{ name: string; lesson: Lesson }> {
  return Object.entries(sampleModules).map(([path, source]) => ({
    name: path.split('/').pop()?.replace('.fader', '') ?? path,
    lesson: parseLesson(source).lesson,
  }));
}
