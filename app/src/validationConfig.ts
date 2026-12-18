// Apply before the first schema is created. Pages disallows dynamic code evaluation.
import {z} from 'zod'

z.config({jitless:true})
